import { describe, it, expect } from 'vitest';
import { routeResultSchema } from '@safarai/types';
import { OlaMapsRouteProvider } from './ola-maps.provider.js';
import { abortError, FAR_DEADLINE, NOW, QUERY, SETTINGS, networkError, olaOk, scriptedRuntime, type ScriptedReply } from './__fixtures__/routing.js';

// Tests mutate deep provider-shaped fixtures; `any` keeps the mutations readable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const TEST_KEY = 'test-key-not-real';

const provider = (script: ScriptedReply[], apiKey = TEST_KEY) => {
  const scripted = scriptedRuntime(script);
  return {
    scripted,
    provider: new OlaMapsRouteProvider({ apiKey, baseUrl: 'https://ola.test/routing/v1', settings: SETTINGS, runtime: scripted.runtime }),
  };
};

const mutated = (mutate: (route: Loose) => void) => {
  const body: Loose = olaOk();
  mutate(body.routes[0]);
  return body;
};

const attemptWith = async (body: unknown, status = 200) => provider([{ status, body }]).provider.calculateRoute(QUERY, FAR_DEADLINE);
const failureKind = async (body: unknown, status = 200) => {
  const attempt = await attemptWith(body, status);
  return attempt.ok ? 'ROUTE' : attempt.failure.kind;
};

describe('OlaMapsRouteProvider', () => {
  it('is not configured without an API key, and makes no request', async () => {
    const { provider: p, scripted } = provider([{ status: 200, body: olaOk() }], '');
    expect(p.isConfigured()).toBe(false);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok ? null : attempt.failure.kind).toBe('NOT_CONFIGURED');
    expect(scripted.calls()).toBe(0);
  });

  it('normalizes a valid response: every leg, summed totals, provider text, provenance', async () => {
    const { provider: p, scripted } = provider([{ status: 200, body: olaOk() }]);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok).toBe(true);
    if (!attempt.ok) return;
    const { route } = attempt;
    expect(routeResultSchema.safeParse(route).success).toBe(true);
    expect(route.provider).toBe('ola-maps');
    expect(route.legs).toHaveLength(2);
    expect(route.distanceMeters).toBe(150_000);
    expect(route.durationSeconds).toBe(9_000);
    expect(route.bounds).toEqual([72.8688, 18.5913, 73.7389, 19.0657]);
    const steps = route.legs.flatMap((l) => l.steps);
    expect(steps.map((s) => s.instruction)).toEqual(['Head east on Test Expressway', 'Turn left onto Test Ghat Road', null]);
    expect(steps.map((s) => s.maneuver)).toEqual([
      { type: 'DEPART', modifier: null },
      { type: 'TURN', modifier: 'LEFT' },
      { type: 'ARRIVE', modifier: null },
    ]);
    // No road-name field is known for Ola; it stays unknown.
    expect(steps.every((s) => s.roadName === null)).toBe(true);
    expect(steps[1].location).toEqual([73.3, 18.8]);
    expect(route.provenance).toMatchObject({ sourceType: 'COMMERCIAL_API', sourceName: 'ola-maps', fetchedAt: NOW.toISOString() });
    expect(scripted.urls[0]).toContain('https://ola.test/routing/v1/directions?');
  });

  it('decodes an encoded overview polyline when no GeoJSON geometry is sent', async () => {
    // Points (19.0657, 72.8688) → (18.8, 73.3) → (18.5913, 73.7389), precision 5.
    const encoded = encodePolyline([
      [19.0657, 72.8688],
      [18.8, 73.3],
      [18.5913, 73.7389],
    ]);
    const attempt = await attemptWith(mutated((r) => {
      delete r.geometry;
      r.overview_polyline = { points: encoded };
    }));
    expect(attempt.ok && attempt.route.geometry.coordinates).toEqual([
      [72.8688, 19.0657],
      [73.3, 18.8],
      [73.7389, 18.5913],
    ]);
  });

  it('never substitutes a straight line for missing or unusable geometry', async () => {
    for (const mutate of [
      (r: Loose) => delete r.geometry,
      (r: Loose) => (r.geometry = { coordinates: [] }),
      (r: Loose) => (r.geometry = { points: '_p~iF~ps|U_ulL' }), // truncated polyline
      (r: Loose) => (r.geometry = { coordinates: [[72.8688, 19.0657]] }),
    ]) {
      const attempt = await attemptWith(mutated(mutate));
      expect(attempt.ok).toBe(false);
      if (!attempt.ok) expect(attempt.failure.kind).toBe('INVALID_RESPONSE');
    }
  });

  it.each([
    ['missing leg distance', (r: Loose) => delete r.legs[0].distance],
    ['missing leg duration', (r: Loose) => delete r.legs[1].duration],
    ['distance object without value', (r: Loose) => (r.legs[0].distance = {})],
    ['string step distance', (r: Loose) => (r.legs[0].steps[0].distance = '80000')],
    ['step without any location', (r: Loose) => delete r.legs[1].steps[0].start_location],
    ['step location without longitude', (r: Loose) => (r.legs[1].steps[0].start_location = { lat: 18.8 })],
    ['no legs', (r: Loose) => (r.legs = [])],
  ])('rejects %s as INVALID_RESPONSE (no zero or endpoint defaults)', async (_label, mutate) => {
    expect(await failureKind(mutated(mutate))).toBe('INVALID_RESPONSE');
  });

  it('takes a step location from its own polyline when no start_location is sent', async () => {
    const attempt = await attemptWith(mutated((r) => {
      delete r.legs[1].steps[0].start_location;
      r.legs[1].steps[0].polyline = encodePolyline([
        [18.8, 73.3],
        [18.7, 73.5],
      ]);
    }));
    expect(attempt.ok && attempt.route.legs[1].steps[0].location).toEqual([73.3, 18.8]);
  });

  it('keeps a missing instruction null and an unknown maneuver UNKNOWN', async () => {
    const attempt = await attemptWith(mutated((r) => {
      delete r.legs[0].steps[0].instructions;
      r.legs[0].steps[0].maneuver = 'keep-calm';
    }));
    expect(attempt.ok).toBe(true);
    if (!attempt.ok) return;
    expect(attempt.route.legs[0].steps[0].instruction).toBeNull();
    expect(attempt.route.legs[0].steps[0].maneuver).toEqual({ type: 'UNKNOWN', modifier: null });
  });

  it('classifies no routes, auth, rate limits and malformed bodies distinctly', async () => {
    expect(await failureKind({ status: 'ZERO_RESULTS', routes: [] })).toBe('NO_ROUTE');
    expect(await failureKind({ error: 'bad key' }, 401)).toBe('AUTH');
    expect(await failureKind({}, 403)).toBe('AUTH');
    expect(await failureKind({}, 429)).toBe('RATE_LIMITED');
    expect(await failureKind({}, 404)).toBe('HTTP_4XX');
    expect(await failureKind({ status: 'OK' })).toBe('INVALID_RESPONSE');
    expect(await failureKind('not json')).toBe('INVALID_RESPONSE');
  });

  it('does not retry auth or rate-limit failures, and keeps the key out of failure details', async () => {
    for (const status of [401, 429]) {
      const { provider: p, scripted } = provider([{ status, body: {} }, { status: 200, body: olaOk() }]);
      const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
      expect(attempt.ok).toBe(false);
      expect(scripted.calls()).toBe(1);
      if (!attempt.ok) expect(attempt.failure.detail).not.toContain(TEST_KEY);
    }
    const { provider: p } = provider([{ error: networkError() }, { error: networkError() }]);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok ? null : attempt.failure).toMatchObject({ kind: 'NETWORK' });
    if (!attempt.ok) expect(attempt.failure.detail).not.toContain(TEST_KEY);
  });

  it('classifies timeouts as TIMEOUT without leaking credentials', async () => {
    const { provider: p, scripted } = provider([{ error: abortError() }, { error: abortError() }]);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok).toBe(false);
    expect(scripted.calls()).toBe(2);
    if (!attempt.ok) {
      expect(attempt.failure.kind).toBe('TIMEOUT');
      expect(attempt.failure.detail).not.toContain(TEST_KEY);
      expect(attempt.failure.detail).toContain('Ola Maps directions timed out');
    }
  });

  it('rejects out-of-range coordinates (lat > 90, lon > 180) as INVALID_RESPONSE', async () => {
    for (const invalidCoords of [
      [[72.8688, 19.0657], [200.0, 18.5913]],
      [[72.8688, 19.0657], [73.7389, 95.0]],
      [[72.8688, -95.0], [73.7389, 18.5913]],
      [[-200.0, 19.0657], [73.7389, 18.5913]],
    ] as [number, number][][]) {
      const attempt = await attemptWith(mutated((r: Loose) => {
        r.geometry = { coordinates: invalidCoords };
      }));
      expect(attempt.ok).toBe(false);
      if (!attempt.ok) {
        expect(attempt.failure.kind).toBe('INVALID_RESPONSE');
      }
    }
  });
});

/** Test-only polyline encoder (precision 5) for [lat, lng] pairs. */
function encodePolyline(points: Array<[number, number]>): string {
  let lastLat = 0;
  let lastLng = 0;
  let out = '';
  const encodeValue = (value: number) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    let chunk = '';
    while (v >= 0x20) {
      chunk += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return chunk + String.fromCharCode(v + 63);
  };
  for (const [lat, lng] of points) {
    const iLat = Math.round(lat * 1e5);
    const iLng = Math.round(lng * 1e5);
    out += encodeValue(iLat - lastLat) + encodeValue(iLng - lastLng);
    lastLat = iLat;
    lastLng = iLng;
  }
  return out;
}
