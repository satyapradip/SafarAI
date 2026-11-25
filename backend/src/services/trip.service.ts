import type { Trip as TripRow } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { CreateTripRequest, TripDto } from '@safarai/types';
import { vehicleService, type VehicleActor } from './vehicle.service.js';

type Decimalish = { toString(): string } | number | null;

/** A stored metric: null stays null (UNKNOWN, DEC-068), never 0. */
const metric = (value: Decimalish): number | null => (value === null ? null : Number(value));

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
    // WRITE: the trip log increments the vehicle's odometer, so only the owner may attach it.
    const vehicle = await vehicleService.getAccessibleVehicle(data.vehicleId, actor, 'WRITE');

    const trip = await prisma.trip.create({
      data: {
        userId,
        vehicleId: vehicle.id,
        // Legacy completed-trip log, not a lifecycle transition (DEC-045).
        status: 'COMPLETED',
        startLocationName: data.startLocationName,
        endLocationName: data.endLocationName,
        startLatitude: data.startLatitude,
        startLongitude: data.startLongitude,
        endLatitude: data.endLatitude,
        endLongitude: data.endLongitude,
        distanceKm: data.distanceKm,
        durationMinutes: data.durationMinutes,
        energyUsedKwh: data.energyUsedKwh,
        avgSpeedKmh: data.avgSpeedKmh,
        costIncurred: data.costIncurred,
        iceCostBaseline: data.iceCostBaseline,
        co2SavedKg: data.co2SavedKg,
      },
      include: {
        vehicle: true,
      },
    });

    // Increment vehicle odometer
    await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: {
        odometerKm: {
          increment: data.distanceKm,
        },
      },
    });

    return toTripDto(trip);
  }

  /**
   * Retrieves user trips
   */
  public async getUserTrips(userId: string): Promise<TripDto[]> {
    const trips = await prisma.trip.findMany({
      where: { userId },
      include: { vehicle: true },
      orderBy: { createdAt: 'desc' },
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
    });

    if (!trip) return null;

    return toTripDto(trip);
  }
}

export const tripService = new TripService();
