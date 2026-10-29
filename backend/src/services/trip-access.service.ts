import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { tripIntentSchema, type TripIntentResponse } from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';

/**
 * Trip and trip-intent authorization (R1-B). Every trip-scoped read or write resolves its resource here
 * first. A client-supplied tripId or intent session id is never proof of access: a stored trip is
 * reachable only by its owner, and an intent session only by the user who created it. A resource the
 * caller may not access answers 404 exactly like a missing one.
 */

const INTENT_PREFIX = 'intent_';
const INTENT_TTL_SECONDS = 86400;
const intentKey = (sessionId: string) => `trip_intent:${sessionId}`;
const itineraryKey = (sessionId: string) => `trip_itinerary:${sessionId}`;

const tripIdSchema = z.string().uuid();

const tripIntentResponseSchema = z.object({
  sessionId: z.string(),
  intent: tripIntentSchema,
  distanceKmEstimated: z.number(),
  estimatedDriveTimeMinutes: z.number(),
  modeHeadline: z.string(),
  recommendedStopsCount: z.number(),
  createdAt: z.string(),
});

/**
 * What is stored for an intent session. `ownerUserId` is null for a guest session, which is reachable
 * only through its unguessable session id and never by an account.
 */
const storedIntentSchema = z.object({
  ownerUserId: z.string().nullable(),
  response: tripIntentResponseSchema,
});

const storedItinerarySchema = z.object({
  ownerUserId: z.string().nullable(),
  itinerary: z.unknown(),
});

const tripsUnavailable = () => new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'Trip data is temporarily unavailable');

export function isIntentSessionId(id: string): boolean {
  return id.startsWith(INTENT_PREFIX);
}

/** A new intent session id: 122 random bits, so a guest session cannot be guessed. */
export function newIntentSessionId(): string {
  return `${INTENT_PREFIX}${randomUUID()}`;
}

/** The caller may use a session created by them, or a guest session; never another user's session. */
function mayUseSession(ownerUserId: string | null, callerUserId: string | undefined): boolean {
  return ownerUserId === null || ownerUserId === callerUserId;
}

/** A value that is missing, malformed or from before ownership was recorded is treated as absent. */
function parseStored<S extends z.ZodTypeAny>(schema: S, raw: string | null): z.infer<S> | null {
  if (!raw) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveIntentSession(response: TripIntentResponse, ownerUserId: string | null): Promise<void> {
  await redis.set(intentKey(response.sessionId), JSON.stringify({ ownerUserId, response }), 'EX', INTENT_TTL_SECONDS);
}

/** The intent session if the caller may use it, otherwise null. */
export async function findAccessibleIntent(
  sessionId: string,
  callerUserId: string | undefined
): Promise<{ ownerUserId: string | null; response: TripIntentResponse } | null> {
  if (!isIntentSessionId(sessionId)) return null;
  const stored = parseStored(storedIntentSchema, await redis.get(intentKey(sessionId)));
  if (!stored || !mayUseSession(stored.ownerUserId, callerUserId)) return null;
  return stored;
}

export async function getAccessibleIntent(sessionId: string, callerUserId: string | undefined) {
  const intent = await findAccessibleIntent(sessionId, callerUserId);
  if (!intent) {
    throw new NotFoundError('Trip intent session');
  }
  return intent;
}

/** The cached itinerary of a session, only for a caller who may use that session. */
export async function findCachedItinerary(sessionId: string, callerUserId: string | undefined): Promise<unknown> {
  const stored = parseStored(storedItinerarySchema, await redis.get(itineraryKey(sessionId)));
  if (!stored || !mayUseSession(stored.ownerUserId, callerUserId)) return null;
  return stored.itinerary;
}

export async function cacheItinerary(sessionId: string, ownerUserId: string | null, itinerary: unknown): Promise<void> {
  await redis.set(itineraryKey(sessionId), JSON.stringify({ ownerUserId, itinerary }), 'EX', INTENT_TTL_SECONDS);
}

/**
 * The stored trip owned by `userId`, otherwise 404. A malformed id is 404 without a query. A database
 * failure is TRIPS_UNAVAILABLE (503), never "not found" and never access.
 */
export async function getOwnedTrip(tripId: string, userId: string) {
  if (!tripIdSchema.safeParse(tripId).success) {
    throw new NotFoundError('Trip');
  }
  let trip;
  try {
    trip = await prisma.trip.findFirst({ where: { id: tripId, userId } });
  } catch {
    throw tripsUnavailable();
  }
  if (!trip) {
    throw new NotFoundError('Trip');
  }
  return trip;
}

/**
 * Account-scoped trip state (expenses): a stored trip the caller owns, or an intent session the caller
 * created while signed in. A guest session has no account to hold such state.
 */
export async function assertTripScopeOwnedBy(tripId: string, userId: string): Promise<void> {
  if (isIntentSessionId(tripId)) {
    const intent = await findAccessibleIntent(tripId, userId);
    if (!intent || intent.ownerUserId !== userId) {
      throw new NotFoundError('Trip');
    }
    return;
  }
  await getOwnedTrip(tripId, userId);
}
