/**
 * Hermetic routing test fixtures. Every payload here is TEST DATA shaped like a provider response;
 * none of it is a real route. No test using these touches the network, Redis or a database.
 */
import type { RouteResult } from '@safarai/types';
import type { RoutingQuery, RoutingRuntime } from '../routing-provider.js';

export const NOW = new Date('2026-10-10T08:00:00.000Z');

export const ORIGIN = { latitude: 19.0657, longitude: 72.8688 };
export const DESTINATION = { latitude: 18.5913, longitude: 73.7389 };
export const QUERY: RoutingQuery = { origin: ORIGIN, destination: DESTINATION, profile: null };

export const SETTINGS = { ttlSeconds: 1800, endpointToleranceMeters: 5000 };

/** A deadline far enough away not to matter, for tests that are not about the deadline. */
export const FAR_DEADLINE = NOW.getTime() + 60 * 60 * 1000;

export type ScriptedReply = { status: number; body: unknown } | { error: Error };

/**
 * A deterministic runtime on a virtual clock. `fetch` replays the script, one reply per call, and
 * records the URLs; each call takes `latencyMs` of virtual time. When that exceeds the attempt's
 * timeout (the last `schedule` call), the clock advances by the timeout and the call fails as aborted,
 * as a real timed-out request would. `sleep` advances the clock; scheduled timers never fire on their own.
 */
export function scriptedRuntime(script: ScriptedReply[], start: Date = NOW, latencyMs = 0) {
  const urls: string[] = [];
  const sleeps: number[] = [];
  const timeouts: number[] = [];
  let clock = start.getTime();
  let call = 0;
  const runtime: RoutingRuntime = {
    fetch: async (input) => {
      urls.push(String(input));
      const reply = script[Math.min(call++, script.length - 1)];
      const timeout = timeouts.length > 0 ? timeouts[timeouts.length - 1] : Infinity;
      if (latencyMs > timeout) {
        clock += timeout;
        throw abortError();
      }
      clock += latencyMs;
      if ('error' in reply) throw reply.error;
      const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body);
      return new Response(text, { status: reply.status });
    },
    now: () => new Date(clock),
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    random: () => 0.5,
    schedule: (ms) => {
      timeouts.push(ms);
      return () => undefined;
    },
  };
  return { runtime, urls, sleeps, timeouts, calls: () => call, clock: () => clock };
}

export const abortError = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
export const networkError = () => new TypeError('fetch failed: getaddrinfo ENOTFOUND https://example.invalid/?api_key=SECRET');

const MID: [number, number] = [73.3, 18.8];
const START: [number, number] = [ORIGIN.longitude, ORIGIN.latitude];
const END: [number, number] = [DESTINATION.longitude, DESTINATION.latitude];

/** OSRM `route` response with two legs (via the midpoint). */
export function osrmOk(): Record<string, unknown> {
  return {
    code: 'Ok',
    routes: [
      {
        distance: 150_000.4,
        duration: 9_000.6,
        geometry: { type: 'LineString', coordinates: [START, MID, END] },
        legs: [
          {
            distance: 75_000.2,
            duration: 4_500.3,
            steps: [
              { distance: 75_000.2, duration: 4_500.3, name: 'Test Expressway', maneuver: { type: 'depart', location: START } },
              { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: MID } },
            ],
          },
          {
            distance: 75_000.2,
            duration: 4_500.3,
            steps: [
              { distance: 75_000.2, duration: 4_500.3, name: 'Test Ghat Road', maneuver: { type: 'turn', modifier: 'slight left', location: MID } },
              { distance: 0, duration: 0, name: 'Test Ghat Road', maneuver: { type: 'arrive', location: END } },
            ],
          },
        ],
      },
    ],
  };
}

/** Ola Maps directions response in the shapes the previous adapter accepted. */
export function olaOk(): Record<string, unknown> {
  return {
    status: 'SUCCESS',
    routes: [
      {
        geometry: { coordinates: [START, MID, END] },
        legs: [
          {
            distance: { value: 80_000 },
            duration: { value: 5_000 },
            steps: [
              {
                distance: { value: 80_000 },
                duration: { value: 5_000 },
                start_location: { lat: START[1], lng: START[0] },
                instructions: 'Head east on Test Expressway',
                maneuver: 'depart',
              },
            ],
          },
          {
            distance: 70_000,
            duration: 4_000,
            steps: [
              {
                distance: 70_000,
                duration: 4_000,
                start_location: { lat: MID[1], lon: MID[0] },
                html_instructions: '<b>Turn left</b> onto Test Ghat Road',
                maneuver: { type: 'turn-left' },
              },
              { distance: 0, duration: 0, start_location: { lat: END[1], lng: END[0] }, maneuver: 'arrive' },
            ],
          },
        ],
      },
    ],
  };
}

/** A canonical live route, as a provider adapter would return it. */
export function canonicalRoute(overrides: Partial<RouteResult> = {}, fetchedAt: Date = NOW, ttlSeconds = 1800): RouteResult {
  return {
    provider: 'osrm',
    providerRouteId: null,
    servedFrom: 'LIVE',
    profile: null,
    geometry: { type: 'LineString', coordinates: [START, MID, END] },
    bounds: [72.8688, 18.5913, 73.7389, 19.0657],
    distanceMeters: 150_000,
    durationSeconds: 9_000,
    legs: [
      {
        distanceMeters: 150_000,
        durationSeconds: 9_000,
        steps: [
          {
            distanceMeters: 150_000,
            durationSeconds: 9_000,
            location: START,
            maneuver: { type: 'DEPART', modifier: null },
            instruction: null,
            roadName: 'Test Expressway',
          },
        ],
      },
    ],
    provenance: {
      sourceType: 'OPEN_DATA_API',
      sourceName: 'osrm',
      sourceRecordId: null,
      fetchedAt: fetchedAt.toISOString(),
      observedAt: null,
      expiresAt: new Date(fetchedAt.getTime() + ttlSeconds * 1000).toISOString(),
      confidence: null,
      rawPayloadHash: 'test-hash',
    },
    ...overrides,
  };
}
