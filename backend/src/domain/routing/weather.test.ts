import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { weatherService } from '../../services/weather.service.js';
import { config } from '../../config/index.js';

const original = { key: config.OPENWEATHER_API_KEY, demo: config.DEMO_MODE };

/** Minimal OpenWeather /forecast payload (test fixture). */
const openWeatherPayload = {
  city: { name: 'Fixture City' },
  list: [
    {
      dt_txt: '2026-10-10 12:00:00',
      main: { temp: 21.4, humidity: 81 },
      weather: [{ main: 'Rain', description: 'moderate rain' }],
      wind: { speed: 5 },
      pop: 0.82,
      rain: { '3h': 4.2 },
    },
  ],
};

beforeEach(() => {
  weatherService.clearCache();
});

afterEach(() => {
  config.OPENWEATHER_API_KEY = original.key;
  config.DEMO_MODE = original.demo;
  vi.restoreAllMocks();
});

describe('WeatherService containment (unknown weather stays unknown)', () => {
  it('samples corridor checkpoints to prevent API flooding', () => {
    const rawCoordinates = Array.from({ length: 50 }, (_, i) => ({
      latitude: 19.0 + i * 0.01,
      longitude: 72.8 + i * 0.01,
      name: `Point ${i}`,
    }));

    const sampled = weatherService.sampleCheckpoints(rawCoordinates, 5);

    expect(sampled.length).toBe(5);
    expect(sampled[0].latitude).toBe(rawCoordinates[0].latitude);
    expect(sampled[sampled.length - 1].latitude).toBe(rawCoordinates[rawCoordinates.length - 1].latitude);
  });

  it('returns UNKNOWN (null) for a point when no provider is configured and demo mode is off', async () => {
    config.OPENWEATHER_API_KEY = '';
    config.DEMO_MODE = false;

    expect(await weatherService.getPointForecast(18.75, 73.41, 'Lonavala Ghats')).toBeNull();
    expect(await weatherService.checkRainAlert(18.75, 73.41)).toBeNull();
  });

  it('reports the corridor as UNAVAILABLE with no condition, temperature or rain values', async () => {
    config.OPENWEATHER_API_KEY = '';
    config.DEMO_MODE = false;

    const report = await weatherService.getCorridorWeather([
      { latitude: 19.076, longitude: 72.877, name: 'Mumbai' },
      { latitude: 18.52, longitude: 73.856, name: 'Pune' },
    ]);

    expect(report).toEqual({ status: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' });
    expect(report).not.toHaveProperty('overallCondition');
    expect(report).not.toHaveProperty('avgTempC');
    expect(report).not.toHaveProperty('maxRainProbabilityPercent');
  });

  it('reports UNAVAILABLE (not "Clear, 25°C, 0% rain") for an empty corridor', async () => {
    expect(await weatherService.getCorridorWeather([])).toEqual({ status: 'UNAVAILABLE', reason: 'NO_COORDINATES' });
  });

  it('treats a provider failure as UNKNOWN and does not cache the failure', async () => {
    config.OPENWEATHER_API_KEY = 'test-key';
    config.DEMO_MODE = false;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));

    expect(await weatherService.getPointForecast(28.63, 77.21)).toBeNull();
    expect(await weatherService.getPointForecast(28.63, 77.21)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('bounds the cache and preserves a recently read forecast on eviction', async () => {
    config.OPENWEATHER_API_KEY = 'test-key';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(JSON.stringify(openWeatherPayload), { status: 200 })
    );
    for (let point = 0; point < 256; point += 1) {
      await weatherService.getPointForecast(20, point / 100);
    }
    await weatherService.getPointForecast(20, 0);
    await weatherService.getPointForecast(20, 2.56);
    await weatherService.getPointForecast(20, 0);
    expect(fetchSpy).toHaveBeenCalledTimes(257);
    await weatherService.getPointForecast(20, 0.01);
    expect(fetchSpy).toHaveBeenCalledTimes(258);
  });

  it('uses and caches real provider data, labelled with its source', async () => {
    config.OPENWEATHER_API_KEY = 'test-key';
    config.DEMO_MODE = false;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify(openWeatherPayload), { status: 200 }));

    const first = await weatherService.getPointForecast(28.63, 77.21, 'Delhi CP');
    const second = await weatherService.getPointForecast(28.63, 77.21, 'Delhi CP');

    expect(first).toEqual(second);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(first?.source).toBe('OPENWEATHER');
    expect(first?.tempC).toBe(21.4);
    expect(first?.rainProbabilityPercent).toBe(82);

    const report = await weatherService.getCorridorWeather([{ latitude: 28.63, longitude: 77.21, name: 'Delhi CP' }]);
    expect(report.status).toBe('AVAILABLE');
    if (report.status !== 'AVAILABLE') return;
    expect(report.hasRainWarning).toBe(true);
    expect(report.unavailableCheckpointCount).toBe(0);
  });

  it.each([
    ['precipitation probability', { pop: undefined }],
    ['condition', { weather: [] }],
  ])('treats a forecast entry missing %s as UNKNOWN, not 0%% rain or "Clear"', async (_label, missing) => {
    config.OPENWEATHER_API_KEY = 'test-key';
    config.DEMO_MODE = false;
    const incomplete = { ...openWeatherPayload, list: [{ ...openWeatherPayload.list[0], ...missing }] };
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(incomplete), { status: 200 }),
    );

    expect(await weatherService.getPointForecast(28.63, 77.21)).toBeNull();
    expect(await weatherService.getCorridorWeather([{ latitude: 28.63, longitude: 77.21 }])).toEqual({
      status: 'UNAVAILABLE',
      reason: 'PROVIDER_UNAVAILABLE',
    });
  });

  it('keeps an explicit 0% precipitation probability as a real value', async () => {
    config.OPENWEATHER_API_KEY = 'test-key';
    config.DEMO_MODE = false;
    const dry = { ...openWeatherPayload, list: [{ ...openWeatherPayload.list[0], pop: 0, rain: undefined }] };
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(dry), { status: 200 }),
    );

    const forecast = await weatherService.getPointForecast(28.63, 77.21);
    expect(forecast?.rainProbabilityPercent).toBe(0);
    expect(forecast?.rainVolumeMm3h).toBeUndefined();
  });

  it('uses seasonal weather only when DEMO_MODE is explicitly enabled, labelled DEMO_SEASONAL', async () => {
    config.OPENWEATHER_API_KEY = '';
    config.DEMO_MODE = true;

    const forecast = await weatherService.getPointForecast(18.75, 73.41, 'Lonavala Ghats');
    expect(forecast?.source).toBe('DEMO_SEASONAL');
    expect(forecast?.isAdverse).toBe(true);

    const alert = await weatherService.checkRainAlert(18.73, 73.44);
    expect(alert?.willRain).toBe(true);
  });
});
