import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { weatherService } from '../../services/weather.service.js';
import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';

// Phase 2: the OpenWeather response is validated at runtime (CLAUDE.md non-negotiable 3). A malformed
// payload or selected entry is UNKNOWN weather (null), never NaN readings, a crash, or a different
// forecast time substituted for the requested one. fetch is mocked; the key is a placeholder.

const original = { key: config.OPENWEATHER_API_KEY, demo: config.DEMO_MODE };

const entry = (overrides: Record<string, unknown> = {}) => ({
  dt_txt: '2026-10-10 12:00:00',
  main: { temp: 21.4, humidity: 81 },
  weather: [{ main: 'Rain', description: 'moderate rain' }],
  wind: { speed: 5 },
  pop: 0.82,
  rain: { '3h': 4.2 },
  ...overrides,
});

function respondWith(body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));
}

beforeEach(() => {
  weatherService.clearCache();
  config.OPENWEATHER_API_KEY = 'test-key';
  config.DEMO_MODE = false;
});

afterEach(() => {
  config.OPENWEATHER_API_KEY = original.key;
  config.DEMO_MODE = original.demo;
  vi.restoreAllMocks();
});

describe('OpenWeather response validation', () => {
  it('accepts a complete entry', async () => {
    respondWith({ city: { name: 'Fixture City' }, list: [entry()] });
    const forecast = await weatherService.getPointForecast(28.63, 77.21, 'Fixture Point');
    expect(forecast).toMatchObject({ source: 'OPENWEATHER', tempC: 21.4, humidityPercent: 81, windSpeedKmh: 18, rainProbabilityPercent: 82, rainVolumeMm3h: 4.2 });
  });

  it('accepts an entry without a rain volume (not reported, not 0)', async () => {
    respondWith({ list: [entry({ rain: undefined })] });
    const forecast = await weatherService.getPointForecast(28.63, 77.21);
    expect(forecast?.rainVolumeMm3h).toBeUndefined();
  });

  it.each([
    ['a non-object body', 'not a forecast'],
    ['no list', { city: { name: 'X' } }],
    ['an empty list', { list: [] }],
    ['a list entry without a time', { list: [{ ...entry(), dt_txt: undefined }] }],
  ])('treats %s as UNKNOWN', async (_label, body) => {
    respondWith(body);
    expect(await weatherService.getPointForecast(28.63, 77.21)).toBeNull();
  });

  it.each([
    ['a missing precipitation probability', { pop: undefined }],
    ['a precipitation probability above 1', { pop: 1.5 }],
    ['a negative precipitation probability', { pop: -0.1 }],
    ['a string temperature', { main: { temp: '21.4', humidity: 81 } }],
    ['a missing temperature', { main: { humidity: 81 } }],
    ['humidity above 100', { main: { temp: 21.4, humidity: 140 } }],
    ['a missing wind', { wind: undefined }],
    ['a negative wind speed', { wind: { speed: -3 } }],
    ['no condition', { weather: [] }],
    ['a blank condition', { weather: [{ main: '', description: 'x' }] }],
    ['a negative rain volume', { rain: { '3h': -1 } }],
  ])('treats a selected entry with %s as UNKNOWN', async (_label, overrides) => {
    respondWith({ list: [entry(overrides)] });
    expect(await weatherService.getPointForecast(28.63, 77.21)).toBeNull();
  });

  it.each([
    ['an HTML error page', '<html><body>502 Bad Gateway</body></html>'],
    ['a truncated JSON body', '{"list":[{"dt_txt":"2026-10-10 12:00:00","main":'],
    ['an empty body', ''],
  ])('treats %s (not parseable JSON) as UNKNOWN, reading the body once', async (_label, raw) => {
    const response = new Response(raw, { status: 200, headers: { 'Content-Type': 'application/json' } });
    const json = vi.spyOn(response, 'json');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    expect(await weatherService.getPointForecast(28.6315, 77.2167)).toBeNull();

    expect(json).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls.map(([obj]) => Object.keys(obj as object)))).not.toMatch(/latitude|longitude/);
  });

  it('reads the response body exactly once for a valid forecast', async () => {
    const response = new Response(JSON.stringify({ list: [entry()] }), { status: 200 });
    const json = vi.spyOn(response, 'json');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    expect(await weatherService.getPointForecast(28.63, 77.21)).not.toBeNull();
    expect(json).toHaveBeenCalledTimes(1);
  });

  it('never substitutes another entry when the requested date entry is malformed', async () => {
    respondWith({
      list: [entry({ dt_txt: '2026-10-10 12:00:00' }), entry({ dt_txt: '2026-10-11 12:00:00', pop: undefined })],
    });
    expect(await weatherService.getPointForecast(28.63, 77.21, undefined, '2026-10-11')).toBeNull();
  });
});

describe('forecast date (DEC-072)', () => {
  it("a date outside the forecast window is UNKNOWN, never another day's forecast (regression)", async () => {
    respondWith({ list: [entry({ dt_txt: '2026-10-10 12:00:00' })] });

    await expect(weatherService.getPointForecast(22.5, 88.3, undefined, '2026-12-25')).resolves.toBeNull();
  });

  it('prefers the entry around midday in India on the requested date', async () => {
    respondWith({ list: [entry({ dt_txt: '2026-10-11 00:00:00', pop: 0.1 }), entry({ dt_txt: '2026-10-11 06:00:00', pop: 0.9 })] });

    const forecast = await weatherService.getPointForecast(22.5, 88.3, undefined, '2026-10-11');

    expect(forecast).toMatchObject({ timestamp: '2026-10-11 06:00:00', rainProbabilityPercent: 90 });
  });
});
