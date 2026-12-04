import type { Trip as TripRow } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { CreateTripRequest, TripDto, TripJournalDto } from '@safarai/types';
import type { VehicleActor } from './vehicle.service.js';
import { ConflictError, NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { getOwnedTrip } from './trip-access.service.js';

type Decimalish = { toString(): string } | number | null;

/** A stored metric: null stays null (UNKNOWN, DEC-068), never 0. */
const metric = (value: Decimalish): number | null => (value === null ? null : Number(value));

/** A UUID derived from the account and its request key, so request keys are isolated between accounts. */
function tripIdForRequest(userId: string, requestId: string): string {
  const hash = createHash('sha256').update(`trip-log:${userId}:${requestId.toLowerCase()}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** The one TripDto mapping (DEC-068): completed logs and live journeys alike; unknown figures are null. */
export function toTripDto(trip: TripRow & { vehicle?: { make: string; model: string } | null }): TripDto {
  const iceCostBaseline = metric(trip.iceCostBaseline);
  const costIncurred = metric(trip.costIncurred);
  const vehicleModel = trip.vehicle ? `${trip.vehicle.make} ${trip.vehicle.model}`.trim() : trip.vehicleLabel?.trim();
  return {
    id: trip.id,
    userId: trip.userId,
    vehicleId: trip.vehicleId,
    ...(vehicleModel ? { vehicleModel } : {}),
    status: trip.status,
    startLocationName: trip.startLocationName,
    endLocationName: trip.endLocationName,
    startLatitude: Number(trip.startLatitude),
    startLongitude: Number(trip.startLongitude),
    endLatitude: Number(trip.endLatitude),
    endLongitude: Number(trip.endLongitude),
    distanceKm: metric(trip.distanceKm),
    durationMinutes: trip.durationMinutes,
    energyUsedKwh: metric(trip.energyUsedKwh),
    avgSpeedKmh: metric(trip.avgSpeedKmh),
    costIncurred,
    iceCostBaseline,
    netFinancialSavings: iceCostBaseline === null || costIncurred === null ? null : Math.max(0, iceCostBaseline - costIncurred),
    co2SavedKg: metric(trip.co2SavedKg),
    createdAt: trip.createdAt.toISOString(),
    startedAt: trip.startedAt ? trip.startedAt.toISOString() : null,
    endedAt: trip.endedAt ? trip.endedAt.toISOString() : null,
  };
}

export class TripService {
  /**
   * Records a trip log into the database, for a vehicle the caller owns (R1-B). Another user's vehicle
   * answers 404 and nothing is written: no trip is attached to it and its odometer is not changed.
   */
  public async createTrip(actor: VehicleActor, data: CreateTripRequest): Promise<TripDto> {
    const userId = actor.sub;
    const { requestId, ...record } = data;
    const stableId = requestId ? tripIdForRequest(userId, requestId) : undefined;
    try {
      const trip = await prisma.$transaction(async (tx) => {
        const { count } = await tx.vehicle.updateMany({
          where: { id: data.vehicleId, userId },
          data: { odometerKm: { increment: data.distanceKm } },
        });
        if (count === 0) throw new NotFoundError('Vehicle');

        return tx.trip.create({
          data: { ...record, ...(stableId ? { id: stableId } : {}), userId, status: 'COMPLETED' },
          include: { vehicle: true },
        });
      });
      return toTripDto(trip);
    } catch (error) {
      if (error instanceof NotFoundError) throw error;
      if (stableId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        // The duplicate insert rolled back its odometer update. Return only the caller's original log.
        const recorded = await this.getTripById(stableId, userId);
        if (recorded?.vehicleId === record.vehicleId && recorded.status === 'COMPLETED') return recorded;
        throw new ConflictError('This trip record identifier is already in use.');
      }
      throw new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'Trip data is temporarily unavailable');
    }
  }

  /**
   * Retrieves user trips
   */
  public async getUserTrips(userId: string, page: { limit?: number; offset?: number } = {}): Promise<TripDto[]> {
    const trips = await prisma.trip.findMany({
      where: { userId },
      include: { vehicle: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(page.limit !== undefined || page.offset !== undefined
        ? { take: page.limit ?? 50, skip: page.offset ?? 0 }
        : {}),
    });

    return trips.map((trip) => toTripDto(trip));
  }

  /**
   * Retrieves a single trip owned by `userId`, with vehicle details. Another user's trip is null (R1-B).
   */
  public async getTripById(tripId: string, userId: string): Promise<TripDto | null> {
    const trip = await prisma.trip.findFirst({
      where: { id: tripId, userId },
      include: { vehicle: true },
    }).catch(() => { throw new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'Trip data is temporarily unavailable'); });

    if (!trip) return null;

    return toTripDto(trip);
  }

  public async getJournal(tripId: string, userId: string): Promise<TripJournalDto> {
    const trip = await getOwnedTrip(tripId, userId);
    return { note: trip.journalNote };
  }

  public async saveJournal(tripId: string, userId: string, data: TripJournalDto): Promise<TripJournalDto> {
    await getOwnedTrip(tripId, userId);
    try {
      const trip = await prisma.trip.update({
        where: { id: tripId, userId }, data: { journalNote: data.note || null }, select: { journalNote: true },
      });
      return { note: trip.journalNote };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') throw new NotFoundError('Trip');
      throw new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'The trip note could not be saved.');
    }
  }
}

export const tripService = new TripService();
