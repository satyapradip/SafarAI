import { prisma } from '../db/prisma.js';
import { CreateTripRequest, TripDto } from '@safarai/types';

export class TripService {
  /**
   * Records a trip log into the database
   */
  public async createTrip(userId: string, data: CreateTripRequest): Promise<TripDto> {
    const trip = await prisma.trip.create({
      data: {
        userId,
        vehicleId: data.vehicleId,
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
      where: { id: data.vehicleId },
      data: {
        odometerKm: {
          increment: data.distanceKm,
        },
      },
    });

    return {
      id: trip.id,
      userId: trip.userId,
      vehicleId: trip.vehicleId,
      vehicleModel: `${trip.vehicle.make} ${trip.vehicle.model}`,
      startLocationName: trip.startLocationName,
      endLocationName: trip.endLocationName,
      startLatitude: Number(trip.startLatitude),
      startLongitude: Number(trip.startLongitude),
      endLatitude: Number(trip.endLatitude),
      endLongitude: Number(trip.endLongitude),
      distanceKm: Number(trip.distanceKm),
      durationMinutes: trip.durationMinutes,
      energyUsedKwh: Number(trip.energyUsedKwh),
      avgSpeedKmh: Number(trip.avgSpeedKmh),
      costIncurred: Number(trip.costIncurred),
      iceCostBaseline: Number(trip.iceCostBaseline),
      netFinancialSavings: Math.max(0, Number(trip.iceCostBaseline) - Number(trip.costIncurred)),
      co2SavedKg: Number(trip.co2SavedKg),
      createdAt: trip.createdAt.toISOString(),
    };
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

    return trips.map((trip) => ({
      id: trip.id,
      userId: trip.userId,
      vehicleId: trip.vehicleId,
      vehicleModel: `${trip.vehicle.make} ${trip.vehicle.model}`,
      startLocationName: trip.startLocationName,
      endLocationName: trip.endLocationName,
      startLatitude: Number(trip.startLatitude),
      startLongitude: Number(trip.startLongitude),
      endLatitude: Number(trip.endLatitude),
      endLongitude: Number(trip.endLongitude),
      distanceKm: Number(trip.distanceKm),
      durationMinutes: trip.durationMinutes,
      energyUsedKwh: Number(trip.energyUsedKwh),
      avgSpeedKmh: Number(trip.avgSpeedKmh),
      costIncurred: Number(trip.costIncurred),
      iceCostBaseline: Number(trip.iceCostBaseline),
      netFinancialSavings: Math.max(0, Number(trip.iceCostBaseline) - Number(trip.costIncurred)),
      co2SavedKg: Number(trip.co2SavedKg),
      createdAt: trip.createdAt.toISOString(),
    }));
  }

  /**
   * Retrieves a single trip by ID with vehicle details
   */
  public async getTripById(tripId: string): Promise<TripDto | null> {
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: { vehicle: true },
    });

    if (!trip) return null;

    return {
      id: trip.id,
      userId: trip.userId,
      vehicleId: trip.vehicleId,
      vehicleModel: `${trip.vehicle.make} ${trip.vehicle.model}`,
      startLocationName: trip.startLocationName,
      endLocationName: trip.endLocationName,
      startLatitude: Number(trip.startLatitude),
      startLongitude: Number(trip.startLongitude),
      endLatitude: Number(trip.endLatitude),
      endLongitude: Number(trip.endLongitude),
      distanceKm: Number(trip.distanceKm),
      durationMinutes: trip.durationMinutes,
      energyUsedKwh: Number(trip.energyUsedKwh),
      avgSpeedKmh: Number(trip.avgSpeedKmh),
      costIncurred: Number(trip.costIncurred),
      iceCostBaseline: Number(trip.iceCostBaseline),
      netFinancialSavings: Math.max(0, Number(trip.iceCostBaseline) - Number(trip.costIncurred)),
      co2SavedKg: Number(trip.co2SavedKg),
      createdAt: trip.createdAt.toISOString(),
    };
  }
}

export const tripService = new TripService();
