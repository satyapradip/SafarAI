import { Prisma, type PrismaClient, type Trip as TripRow } from '@prisma/client';
import { z } from 'zod';
import {
  canTransitionTripStatus,
  liveTransitionsFrom,
  straightLineKm,
  LIVE_LOCATION_MAX_AGE_MS,
  LIVE_LOCATION_MAX_FUTURE_SKEW_MS,
  LIVE_LOCATION_MIN_INTERVAL_MS,
  type LiveTripDto,
  type LiveTripLocation,
  type StartLiveTripRequest,
  type TripLocationRequest,
  type TripLocationResult,
  type TripStateEvent,
  type TripLocationEvent,
  type TripTransitionRequest,
  type TripTransitionResult,
  type TokenPayload,
  type TripIntentResponse,
} from '@safarai/types';
import { prisma as defaultPrisma } from '../db/prisma.js';
import { AppError, NotFoundError, ServiceUnavailableError, logger } from '../middleware/error.middleware.js';
import { findAccessibleIntent } from './trip-access.service.js';
import { vehicleService } from './vehicle.service.js';
import { socketService } from '../realtime/socket.js';

/**
 * Live Trip lifecycle (Phase 8, DEC-068). The server owns status, version, times and the last known location.
 *
 * - Every read and write is scoped by the verified user id; another user's trip answers 404 like a missing one.
 * - Lifecycle changes run in a PostgreSQL transaction and are conditional on the expected status AND
 *   `stateVersion` (optimistic concurrency); the version is incremented in the same UPDATE. A stale version is 409.
 * - PostgreSQL enforces one ACTIVE/PAUSED trip per user and one live trip per plan (migration 0003_live_trip);
 *   the application checks only produce clearer errors, they are not the guard.
 * - Location: only while ACTIVE; only the latest fix is stored and it is cleared on COMPLETED/CANCELLED.
 *   Acceptance (newer device time, >= 5 s since the last accepted fix) is decided by one conditional UPDATE, so
 *   concurrent and replayed requests cannot both win. Coordinates are never logged.
 */

export type LiveTripActor = Pick<TokenPayload, 'sub' | 'role'>;

/** Delivers committed state to the trip room. Implementations never throw (socket.ts re-authorizes members). */
export interface LiveTripPublisher {
  tripState(tripId: string, event: TripStateEvent): Promise<void> | void;
  tripLocation(tripId: string, event: TripLocationEvent): Promise<void> | void;
}

type Db = Pick<PrismaClient, 'trip' | '$transaction'>;
type Tx = Pick<Prisma.TransactionClient, 'trip'>;

type IntentLookup = (
  sessionId: string,
  userId: string
) => Promise<{ ownerUserId: string | null; response: TripIntentResponse } | null>;
type VehicleLookup = (vehicleId: string, actor: LiveTripActor) => Promise<{ id: string; make: string; model: string }>;

export interface LiveTripDeps {
  db: Db;
  now: () => Date;
  publisher: LiveTripPublisher;
  findIntent: IntentLookup;
  findVehicle: VehicleLookup;
}

const uuidSchema = z.string().uuid();
const NAME_MAX = 200;
const LABEL_MAX = 120;

function liveError(code: string, status: number, message: string, details?: unknown): AppError {
  return new AppError(code, status, message, details);
}

const tripsUnavailable = () => new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'Trip data is temporarily unavailable');

function isUniqueViolation(err: unknown): err is Prisma.PrismaClientKnownRequestError {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** Domain errors pass through; anything else from the database is 503, never "not found" and never success. */
function dbFailure(err: unknown): Error {
  return err instanceof AppError ? err : tripsUnavailable();
}

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

function lastLocationOf(row: TripRow): LiveTripLocation | null {
  if (
    row.lastLatitude === null ||
    row.lastLongitude === null ||
    row.lastAccuracyM === null ||
    row.lastLocationAt === null ||
    row.lastLocationReceivedAt === null
  ) {
    return null;
  }
  return {
    latitude: Number(row.lastLatitude),
    longitude: Number(row.lastLongitude),
    accuracyM: row.lastAccuracyM,
    recordedAt: row.lastLocationAt.toISOString(),
    receivedAt: row.lastLocationReceivedAt.toISOString(),
  };
}

type RowWithVehicle = TripRow & { vehicle?: { make: string; model: string } | null };

export function toLiveTripDto(row: RowWithVehicle): LiveTripDto {
  const lastLocation = lastLocationOf(row);
  const end = { latitude: Number(row.endLatitude), longitude: Number(row.endLongitude) };
  const savedVehicle = row.vehicle ? `${row.vehicle.make} ${row.vehicle.model}`.trim() : '';
  return {
    id: row.id,
    status: row.status,
    stateVersion: row.stateVersion,
    allowedTransitions: liveTransitionsFrom(row.status),
    sourceIntentId: row.sourceIntentId,
    vehicleId: row.vehicleId,
    vehicleLabel: savedVehicle || row.vehicleLabel || null,
    startSocPercent: row.startSocPercent,
    startLocationName: row.startLocationName,
    endLocationName: row.endLocationName,
    startLatitude: Number(row.startLatitude),
    startLongitude: Number(row.startLongitude),
    endLatitude: end.latitude,
    endLongitude: end.longitude,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    startedAt: iso(row.startedAt),
    pausedAt: iso(row.pausedAt),
    endedAt: iso(row.endedAt),
    lastLocation,
    straightLineKmToDestination: lastLocation ? Math.round(straightLineKm(lastLocation, end) * 10) / 10 : null,
    liveBattery: 'UNKNOWN',
  };
}

export function toTripStateEvent(row: TripRow): TripStateEvent {
  return {
    tripId: row.id,
    status: row.status,
    stateVersion: row.stateVersion,
    startedAt: iso(row.startedAt),
    pausedAt: iso(row.pausedAt),
    endedAt: iso(row.endedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Columns a transition writes, besides the status and the version increment. */
function transitionData(from: TripRow['status'], to: TripTransitionRequest['to'], now: Date): Prisma.TripUpdateManyMutationInput {
  switch (to) {
    case 'ACTIVE':
      // PLANNED -> ACTIVE starts the trip; PAUSED -> ACTIVE resumes it (the start time is kept).
      return from === 'PLANNED' ? { startedAt: now, pausedAt: null } : { pausedAt: null };
    case 'PAUSED':
      // The last fix is kept while paused (DEC-068 decision 2).
      return { pausedAt: now };
    case 'COMPLETED':
    case 'CANCELLED':
      // Location retention ends with the trip.
      return {
        endedAt: now,
        pausedAt: null,
        lastLatitude: null,
        lastLongitude: null,
        lastAccuracyM: null,
        lastLocationAt: null,
        lastLocationReceivedAt: null,
      };
  }
}

export class LiveTripService {
  constructor(private readonly deps: LiveTripDeps) {}

  /**
   * The caller's live trip. Only rows created by the lifecycle (`sourceIntentId` set by `POST /trips/live`) are
   * live trips: legacy trip logs (POST /trips, and pre-0002 rows that carry the column default DRAFT) are never
   * reachable here, so §37's DRAFT -> CANCELLED can never relabel a historical completed log. They answer 404.
   */
  private async findOwned(db: Tx, tripId: string, userId: string): Promise<RowWithVehicle> {
    if (!uuidSchema.safeParse(tripId).success) throw new NotFoundError('Trip');
    const row = await db.trip.findFirst({
      where: { id: tripId, userId, sourceIntentId: { not: null } },
      include: { vehicle: true },
    });
    if (!row) throw new NotFoundError('Trip');
    return row;
  }

  /** `GET /trips/:id/live`: the authoritative state, used on load and after every reconnect. */
  async getLive(userId: string, tripId: string): Promise<LiveTripDto> {
    try {
      return toLiveTripDto(await this.findOwned(this.deps.db, tripId, userId));
    } catch (err) {
      throw dbFailure(err);
    }
  }

  /**
   * `POST /trips/live`: the PLANNED trip for a plan the caller may use (their own, or a guest plan opened in
   * this browser before signing in). Idempotent per plan: a repeat returns the caller's existing trip. A plan
   * already started by another account is 409 without revealing that trip.
   */
  async startFromPlan(actor: LiveTripActor, input: StartLiveTripRequest): Promise<{ trip: LiveTripDto; created: boolean }> {
    const userId = actor.sub;
    let intent: Awaited<ReturnType<IntentLookup>>;
    try {
      intent = await this.deps.findIntent(input.intentSessionId, userId);
    } catch {
      throw tripsUnavailable();
    }
    if (!intent) throw new NotFoundError('Trip plan');

    const existing = await this.existingForPlan(input.intentSessionId, userId);
    if (existing) return { trip: existing, created: false };

    let vehicle: { id: string; make: string; model: string } | null = null;
    if (input.vehicleId) vehicle = await this.deps.findVehicle(input.vehicleId, actor);

    const plan = intent.response.intent;
    const typedVehicle = plan.evParams?.vehicleModel?.trim() || null;
    const startSoc = plan.evParams?.startingSocPercent;
    try {
      const row = await this.deps.db.trip.create({
        data: {
          userId,
          vehicleId: vehicle?.id ?? null,
          vehicleLabel: vehicle ? null : typedVehicle?.slice(0, LABEL_MAX) ?? null,
          status: 'PLANNED',
          sourceIntentId: input.intentSessionId,
          startSocPercent: typeof startSoc === 'number' && Number.isFinite(startSoc) ? Math.round(startSoc) : null,
          startLocationName: plan.origin.name.slice(0, NAME_MAX),
          endLocationName: plan.destination.name.slice(0, NAME_MAX),
          startLatitude: plan.origin.latitude,
          startLongitude: plan.origin.longitude,
          endLatitude: plan.destination.latitude,
          endLongitude: plan.destination.longitude,
          // Metrics stay NULL (unknown) until a completed trip reports them.
        },
        include: { vehicle: true },
      });
      logger.info({ tripId: row.id }, 'Live trip created from plan');
      return { trip: toLiveTripDto(row), created: true };
    } catch (err) {
      if (isUniqueViolation(err)) {
        // A concurrent start for the same plan won the unique index: answer as the repeat would.
        const raced = await this.existingForPlan(input.intentSessionId, userId);
        if (raced) return { trip: raced, created: false };
      }
      throw dbFailure(err);
    }
  }

  private async existingForPlan(intentSessionId: string, userId: string): Promise<LiveTripDto | null> {
    let row: RowWithVehicle | null;
    try {
      row = await this.deps.db.trip.findUnique({ where: { sourceIntentId: intentSessionId }, include: { vehicle: true } });
    } catch {
      throw tripsUnavailable();
    }
    if (!row) return null;
    if (row.userId !== userId) {
      throw liveError('PLAN_ALREADY_STARTED', 409, 'This trip plan has already been started from another account.');
    }
    return toLiveTripDto(row);
  }

  /**
   * `POST /trips/:id/transition`. In one transaction: read the owned row, check the version and the §37 rule,
   * then UPDATE ... WHERE status = <from> AND state_version = <expected>, incrementing the version. Repeating
   * a transition that was just applied (same target, version already advanced by one) is answered as a replay
   * with no write and no event.
   */
  async transition(userId: string, tripId: string, input: TripTransitionRequest): Promise<TripTransitionResult> {
    const now = this.deps.now();
    let result: { row: TripRow & { vehicle?: { make: string; model: string } | null }; replayed: boolean };
    try {
      result = await this.deps.db.$transaction(async (tx) => {
        const current = await this.findOwned(tx, tripId, userId);

        if (current.status === input.to && current.stateVersion === input.expectedVersion + 1) {
          return { row: current, replayed: true };
        }
        if (current.stateVersion !== input.expectedVersion) {
          throw liveError('STALE_STATE_VERSION', 409, 'This trip changed since you last loaded it. Reload and try again.', {
            status: current.status,
            stateVersion: current.stateVersion,
          });
        }
        if (!canTransitionTripStatus(current.status, input.to)) {
          throw liveError('INVALID_TRIP_TRANSITION', 409, `A ${current.status.toLowerCase()} trip cannot become ${input.to.toLowerCase()}.`, {
            status: current.status,
            allowedTransitions: liveTransitionsFrom(current.status),
          });
        }
        if (input.to === 'ACTIVE') {
          const other = await tx.trip.findFirst({
            where: { userId, status: { in: ['ACTIVE', 'PAUSED'] }, NOT: { id: current.id } },
            select: { id: true },
          });
          if (other) throw activeTripExists(other.id);
        }

        const updated = await tx.trip.updateMany({
          where: { id: current.id, userId, status: current.status, stateVersion: input.expectedVersion },
          data: { ...transitionData(current.status, input.to, now), status: input.to, stateVersion: { increment: 1 } },
        });
        if (updated.count !== 1) {
          throw liveError('STALE_STATE_VERSION', 409, 'This trip changed since you last loaded it. Reload and try again.');
        }
        return { row: await this.findOwned(tx, current.id, userId), replayed: false };
      });
    } catch (err) {
      // The partial unique index is the real guard against a second live trip (a concurrent start).
      if (isUniqueViolation(err)) throw activeTripExists(null);
      throw dbFailure(err);
    }

    if (!result.replayed) {
      logger.info({ tripId: result.row.id, status: result.row.status, stateVersion: result.row.stateVersion }, 'Live trip transition');
      await this.deps.publisher.tripState(result.row.id, toTripStateEvent(result.row));
    }
    return { trip: toLiveTripDto(result.row), replayed: result.replayed };
  }

  /**
   * `POST /trips/:id/location`. Time checks use the server clock. The conditional UPDATE stores the fix only if
   * the trip is ACTIVE, the fix is newer (device time) than the stored one, and the last accepted fix was
   * received at least 5 s ago. A valid fix that loses either check is answered 200 `accepted: false`.
   */
  async recordLocation(userId: string, tripId: string, input: TripLocationRequest): Promise<TripLocationResult> {
    const now = this.deps.now();
    const recordedAt = new Date(input.recordedAt);
    if (Number.isNaN(recordedAt.getTime())) {
      throw liveError('INVALID_LOCATION_TIME', 422, 'The location timestamp is invalid.');
    }
    if (recordedAt.getTime() > now.getTime() + LIVE_LOCATION_MAX_FUTURE_SKEW_MS) {
      throw liveError('LOCATION_IN_FUTURE', 422, 'The location timestamp is in the future. Check the device clock.');
    }
    if (now.getTime() - recordedAt.getTime() > LIVE_LOCATION_MAX_AGE_MS) {
      throw liveError('STALE_LOCATION', 422, 'The location is more than two minutes old and was not used.');
    }

    try {
      const current = await this.findOwned(this.deps.db, tripId, userId);
      if (current.status !== 'ACTIVE') throw tripNotActive(current.status);
      // A device timestamp from before the trip started is not a position of this trip (start time never changes).
      if (current.startedAt && recordedAt.getTime() < current.startedAt.getTime()) {
        throw liveError('STALE_LOCATION', 422, 'The location was recorded before this trip started and was not used.');
      }

      const minReceivedAt = new Date(now.getTime() - LIVE_LOCATION_MIN_INTERVAL_MS);
      const updated = await this.deps.db.trip.updateMany({
        where: {
          id: current.id,
          userId,
          status: 'ACTIVE',
          AND: [
            { OR: [{ lastLocationAt: null }, { lastLocationAt: { lt: recordedAt } }] },
            { OR: [{ lastLocationReceivedAt: null }, { lastLocationReceivedAt: { lte: minReceivedAt } }] },
          ],
        },
        data: {
          lastLatitude: input.latitude,
          lastLongitude: input.longitude,
          lastAccuracyM: Math.round(input.accuracyM),
          lastLocationAt: recordedAt,
          lastLocationReceivedAt: now,
        },
      });

      const after = await this.findOwned(this.deps.db, current.id, userId);
      const lastLocation = lastLocationOf(after);
      if (updated.count === 1) {
        if (lastLocation) await this.deps.publisher.tripLocation(after.id, { tripId: after.id, ...lastLocation });
        return { accepted: true, reason: null, lastLocation };
      }
      if (after.status !== 'ACTIVE') throw tripNotActive(after.status);
      const notNewer = after.lastLocationAt !== null && after.lastLocationAt.getTime() >= recordedAt.getTime();
      return { accepted: false, reason: notNewer ? 'NOT_NEWER' : 'THROTTLED', lastLocation };
    } catch (err) {
      throw dbFailure(err);
    }
  }
}

function activeTripExists(tripId: string | null): AppError {
  return liveError(
    'ACTIVE_TRIP_EXISTS',
    409,
    'You already have a trip in progress. End or cancel it before starting another.',
    tripId ? { activeTripId: tripId } : undefined
  );
}

function tripNotActive(status: TripRow['status']): AppError {
  return liveError('TRIP_NOT_ACTIVE', 409, `Location is recorded only while a trip is active (this trip is ${status.toLowerCase()}).`, {
    status,
  });
}

export const liveTripService = new LiveTripService({
  db: defaultPrisma,
  now: () => new Date(),
  publisher: {
    tripState: (id, e) => socketService.emitTripState(id, e),
    tripLocation: (id, e) => socketService.emitTripLocation(id, e),
  },
  findIntent: (sessionId, userId) => findAccessibleIntent(sessionId, userId),
  // A trip attaches only a vehicle the caller owns (same rule as recording a trip log).
  findVehicle: (vehicleId, actor) => vehicleService.getAccessibleVehicle(vehicleId, actor, 'WRITE'),
});
