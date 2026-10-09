import { describe, it, expect } from 'vitest';
import { routeResultSchema } from '@safarai/types';
import { OsrmRouteProvider } from './osrm.provider.js';
import { FAR_DEADLINE, NOW, QUERY, SETTINGS, abortError, osrmOk, scriptedRuntime, type ScriptedReply } from './__fixtures__/routing.js';

const provider = (script: ScriptedReply[], baseUrl = 'https://osrm.test') => {
  const scripted = scriptedRuntime(script);
  return { scripted, provider: new OsrmRouteProvider({ baseUrl, settings: SETTINGS, runtime: scripted.runtime }) };
};

// Tests mutate deep provider-shaped fixtures; `any` keeps the mutations readable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const failureOf = async (body: unknown, status = 200) => {
  const { provider: p } = provider([{ status, body }]);
  const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
  expect(attempt.ok).toBe(false);
  return attempt.ok ? null : attempt.failure;
};

const mutated = (mutate: (route: Loose) => void) => {
  const body = osrmOk();
  mutate((body.routes as Loose[])[0]);
  return body;
};

describe('OsrmRouteProvider', () => {
  it('is not configured, and never calls out, without an explicit OSRM_API_URL', async () => {
    const { provider: p, scripted } = provider([{ status: 200, body: osrmOk() }], '  ');
    expect(p.isConfigured()).toBe(false);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok ? null : attempt.failure.kind).toBe('NOT_CONFIGURED');
    expect(scripted.calls()).toBe(0);
  });

  it('normalizes a valid response into a canonical route: all legs, bounds, provenance', async () => {
    const { provider: p, scripted } = provider([{ status: 200, body: osrmOk() }]);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok).toBe(true);
    if (!attempt.ok) return;
    const { route } = attempt;
    expect(routeResultSchema.safeParse(route).success).toBe(true);
    expect(route.provider).toBe('osrm');
    expect(route.servedFrom).toBe('LIVE');
    expect(route.distanceMeters).toBe(150_000);
    expect(route.durationSeconds).toBe(9_001);
    expect(route.legs).toHaveLength(2);
    expect(route.legs.map((l) => l.steps.length)).toEqual([2, 2]);
    expect(route.bounds).toEqual([72.8688, 18.5913, 73.7389, 19.0657]);
    expect(route.legs[1].steps[0].maneuver).toEqual({ type: 'TURN', modifier: 'SLIGHT_LEFT' });
    // OSRM gives no instruction text, and an empty road name is unknown, not a placeholder.
    expect(route.legs[0].steps[0].instruction).toBeNull();
    expect(route.legs[0].steps[1].roadName).toBeNull();
    expect(route.provenance).toMatchObject({
      sourceType: 'OPEN_DATA_API',
      sourceName: 'osrm',
      fetchedAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + 1_800_000).toISOString(),
    });
    expect(route.provenance.rawPayloadHash).toMatch(/^[0-9a-f]{64}$/);
    expect(scripted.urls[0]).toBe(
      'https://osrm.test/route/v1/driving/72.8688,19.0657;73.7389,18.5913?overview=full&geometries=geojson&steps=true&alternatives=false',
    );
  });

  it.each([
    ['NoRoute', 400],
    ['NoSegment', 400],
    ['NoRoute', 200],
  ])('classifies code %s (HTTP %i) as NO_ROUTE', async (code, status) => {
    expect((await failureOf({ code }, status))?.kind).toBe('NO_ROUTE');
  });

  it('classifies Ok with no routes as NO_ROUTE', async () => {
    expect((await failureOf({ code: 'Ok', routes: [] }))?.kind).toBe('NO_ROUTE');
  });

  it.each([
    ['missing geometry', (r: Loose) => delete r.geometry],
    ['missing distance', (r: Loose) => delete r.distance],
    ['missing duration', (r: Loose) => delete r.duration],
    ['string distance', (r: Loose) => (r.distance = '150000')],
    ['negative duration', (r: Loose) => (r.duration = -1)],
    ['no legs', (r: Loose) => (r.legs = [])],
    ['step without location', (r: Loose) => delete r.legs[0].steps[0].maneuver.location],
    ['step location out of range', (r: Loose) => (r.legs[0].steps[0].maneuver.location = [200, 19])],
    ['one-point geometry', (r: Loose) => (r.geometry.coordinates = [[72.8688, 19.0657]])],
  ])('rejects a malformed route (%s) as INVALID_RESPONSE, never filling in values', async (_label, mutate) => {
    expect((await failureOf(mutated(mutate)))?.kind).toBe('INVALID_RESPONSE');
  });

  it('rejects non-finite numbers (which JSON cannot carry) via a non-JSON body', async () => {
    expect((await failureOf('{"code":"Ok","routes":[{"distance":NaN}]}'))?.kind).toBe('INVALID_RESPONSE');
  });

  it('rejects an unknown error code and a non-envelope body', async () => {
    expect((await failureOf({ code: 'TooBig' }))?.kind).toBe('INVALID_RESPONSE');
    expect((await failureOf([1, 2, 3]))?.kind).toBe('INVALID_RESPONSE');
  });

  it('rejects a route whose distance is shorter than the straight line between its endpoints', async () => {
    expect((await failureOf(mutated((r) => (r.distance = 1_000))))?.detail).toMatch(/shorter than/);
  });

  it('rejects implausible endpoints (beyond 5 km) but accepts road snapping within tolerance', async () => {
    const far = await failureOf(mutated((r) => (r.geometry.coordinates[0] = [72.95, 19.0657])));
    expect(far?.kind).toBe('INVALID_RESPONSE');
    expect(far?.detail).toMatch(/requested origin/);
    const lastFar = await failureOf(mutated((r) => (r.geometry.coordinates[2] = [73.7389, 18.7])));
    expect(lastFar?.detail).toMatch(/requested destination/);

    const { provider: p } = provider([{ status: 200, body: mutated((r) => (r.geometry.coordinates[0] = [72.88, 19.07])) }]);
    expect((await p.calculateRoute(QUERY, FAR_DEADLINE)).ok).toBe(true);
  });

  it('retries a timeout once, then reports TIMEOUT', async () => {
    const { provider: p, scripted } = provider([{ error: abortError() }, { error: abortError() }]);
    const attempt = await p.calculateRoute(QUERY, FAR_DEADLINE);
    expect(attempt.ok ? null : attempt.failure.kind).toBe('TIMEOUT');
    expect(attempt.tries).toBe(2);
    expect(scripted.calls()).toBe(2);
  });

  it('does not retry an invalid response', async () => {
    const { provider: p, scripted } = provider([{ status: 200, body: { code: 'Ok', routes: [{}] } }, { status: 200, body: osrmOk() }]);
    expect((await p.calculateRoute(QUERY, FAR_DEADLINE)).ok).toBe(false);
    expect(scripted.calls()).toBe(1);
  });
});
