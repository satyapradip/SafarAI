import { z } from 'zod';
import { tripStatusSchema, TripStatusEnum, type TripStatus } from '../enums.js';
import { allowedTripStatusTransitions } from './state.js';

/**
 * Live Trip contract (Phase 8, DEC-068). A live trip is a persisted `Trip` row moving through the ARCHITECTURE
 * §37 state machine (`canTransitionTripStatus`). The server is authoritative for status, version, times and the
 * last known location; clients reconcile to `GET /trips/:id/live` and drop socket events that are not newer than
 * what they hold.
 *
 * There is no vehicle telemetry source: live battery state is always UNKNOWN. The only battery facts are the
 * start level the traveler entered (`startSocPercent`) and the planner's estimates, which are labelled as such.
 */

/** Intent session ids as the backend issues them: `intent_` + a UUID. */
export const INTENT_SESSION_ID_PATTERN = /^intent_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A fix older than this (by its device timestamp, against the server clock) is refused. */
export const LIVE_LOCATION_MAX_AGE_MS = 2 * 60 * 1000;
/** Clock-skew tolerance for a device timestamp; anything later than server time + this is a future fix and refused. */
export const LIVE_LOCATION_MAX_FUTURE_SKEW_MS = 5 * 1000;
/** At most one accepted fix per trip in this interval (server receive time). */
export const LIVE_LOCATION_MIN_INTERVAL_MS = 5 * 1000;
/** A fix less precise than this (metres, 68 % radius as the Geolocation API reports it) is refused. */
export const LIVE_LOCATION_MAX_ACCURACY_M = 1000;

/** The statuses a client may request. DRAFT/PLANNING belong to planning, which lives in intent sessions. */
export const tripTransitionTargetSchema = z.enum([
  TripStatusEnum.ACTIVE,
  TripStatusEnum.PAUSED,
  TripStatusEnum.COMPLETED,
  TripStatusEnum.CANCELLED,
]);
export type TripTransitionTarget = z.infer<typeof tripTransitionTargetSchema>;

/** `POST /trips/live`: create (or return) the live trip for a plan the caller may use. */
export const startLiveTripRequestSchema = z
  .object({
    intentSessionId: z.string().regex(INTENT_SESSION_ID_PATTERN, 'Not a trip plan id'),
    /** A saved vehicle the caller owns. Omitted: the plan's typed vehicle is recorded as a label only. */
    vehicleId: z.string().uuid().optional(),
  })
  .strict();
export type StartLiveTripRequest = z.infer<typeof startLiveTripRequestSchema>;

/** `POST /trips/:id/transition`. `expectedVersion` is the `stateVersion` the client last saw. */
export const tripTransitionRequestSchema = z
  .object({
    to: tripTransitionTargetSchema,
    expectedVersion: z.number().int().min(0),
  })
  .strict();
export type TripTransitionRequest = z.infer<typeof tripTransitionRequestSchema>;

/** `POST /trips/:id/location`. Ownership comes from the token and the trip id only, never from the body. */
export const tripLocationRequestSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracyM: z.number().finite().positive().max(LIVE_LOCATION_MAX_ACCURACY_M),
    recordedAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type TripLocationRequest = z.infer<typeof tripLocationRequestSchema>;

export const liveTripLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().int().min(0),
  /** Device time of the fix. */
  recordedAt: z.string().datetime(),
  /** Server time the fix was accepted. */
  receivedAt: z.string().datetime(),
});
export type LiveTripLocation = z.infer<typeof liveTripLocationSchema>;

/** `GET /trips/:id/live` and the result of create / transition. */
export const liveTripSchema = z.object({
  id: z.string().uuid(),
  status: tripStatusSchema,
  stateVersion: z.number().int().min(0),
  /** Statuses the server would accept next (ARCHITECTURE §37), so the client offers only real actions. */
  allowedTransitions: z.array(tripTransitionTargetSchema),
  sourceIntentId: z.string().nullable(),
  vehicleId: z.string().uuid().nullable(),
  /** Make/model of the saved vehicle, or the vehicle typed in the plan. */
  vehicleLabel: z.string().nullable(),
  /** Battery level the traveler entered when planning (not telemetry). */
  startSocPercent: z.number().min(0).max(100).nullable(),
  startLocationName: z.string(),
  endLocationName: z.string(),
  startLatitude: z.number(),
  startLongitude: z.number(),
  endLatitude: z.number(),
  endLongitude: z.number(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  startedAt: z.string().datetime().nullable(),
  pausedAt: z.string().datetime().nullable(),
  endedAt: z.string().datetime().nullable(),
  /** Last accepted fix; null before the first fix and after the trip is completed or cancelled. */
  lastLocation: liveTripLocationSchema.nullable(),
  /** Great-circle distance from the last fix to the destination. Not a route distance. */
  straightLineKmToDestination: z.number().min(0).nullable(),
  /** No vehicle telemetry source is integrated. */
  liveBattery: z.literal('UNKNOWN'),
});
export type LiveTripDto = z.infer<typeof liveTripSchema>;

export const tripTransitionResultSchema = z.object({
  trip: liveTripSchema,
  /** True when the request repeated a transition that had already been applied (no change, no event). */
  replayed: z.boolean(),
});
export type TripTransitionResult = z.infer<typeof tripTransitionResultSchema>;

export const locationIgnoredReasonSchema = z.enum(['NOT_NEWER', 'THROTTLED']);
export type LocationIgnoredReason = z.infer<typeof locationIgnoredReasonSchema>;

export const tripLocationResultSchema = z.object({
  accepted: z.boolean(),
  /** Why a valid fix was not stored: not newer than the stored one, or within the 5 s interval. */
  reason: locationIgnoredReasonSchema.nullable(),
  lastLocation: liveTripLocationSchema.nullable(),
});
export type TripLocationResult = z.infer<typeof tripLocationResultSchema>;

// ---------- Socket.IO server → client events (trip room, owner only) ----------

export const TRIP_STATE_EVENT = 'trip:state';
export const TRIP_LOCATION_EVENT = 'trip:location';

export const tripStateEventSchema = z.object({
  tripId: z.string().uuid(),
  status: tripStatusSchema,
  stateVersion: z.number().int().min(0),
  startedAt: z.string().datetime().nullable(),
  pausedAt: z.string().datetime().nullable(),
  endedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});
export type TripStateEvent = z.infer<typeof tripStateEventSchema>;

export const tripLocationEventSchema = liveTripLocationSchema.extend({ tripId: z.string().uuid() });
export type TripLocationEvent = z.infer<typeof tripLocationEventSchema>;

// ---------- Pure helpers shared by server and client ----------

/** Statuses a client may request from `from` (ARCHITECTURE §37 restricted to the client targets). */
export function liveTransitionsFrom(from: TripStatus): TripTransitionTarget[] {
  return allowedTripStatusTransitions(from).filter(
    (s): s is TripTransitionTarget => tripTransitionTargetSchema.safeParse(s).success
  );
}

/** Great-circle distance in km (mean Earth radius). Straight line only: never a route distance. */
export function straightLineKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Whether an incoming state event is newer than the one held (duplicates and replays are dropped). */
export function isNewerTripState(held: { stateVersion: number } | null, incoming: { stateVersion: number }): boolean {
  return held === null || incoming.stateVersion > held.stateVersion;
}

/** Whether an incoming fix is newer than the one held, by device time. */
export function isNewerTripLocation(held: { recordedAt: string } | null, incoming: { recordedAt: string }): boolean {
  if (held === null) return true;
  return Date.parse(incoming.recordedAt) > Date.parse(held.recordedAt);
}
