import { z } from 'zod';

export const createTripSchema = z.object({
  vehicleId: z.string().uuid(),
  startLocationName: z.string().min(2),
  endLocationName: z.string().min(2),
  startLatitude: z.number().min(-90).max(90),
  startLongitude: z.number().min(-180).max(180),
  endLatitude: z.number().min(-90).max(90),
  endLongitude: z.number().min(-180).max(180),
  distanceKm: z.number().positive(),
  durationMinutes: z.number().int().positive(),
  energyUsedKwh: z.number().positive(),
  avgSpeedKmh: z.number().positive(),
  costIncurred: z.number().min(0),
  iceCostBaseline: z.number().min(0),
  co2SavedKg: z.number().min(0),
});

export type CreateTripRequest = z.infer<typeof createTripSchema>;

export interface TripDto {
  id: string;
  userId: string;
  vehicleId: string;
  vehicleModel?: string;
  startLocationName: string;
  endLocationName: string;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  distanceKm: number;
  durationMinutes: number;
  energyUsedKwh: number;
  avgSpeedKmh: number;
  costIncurred: number;
  iceCostBaseline: number;
  netFinancialSavings: number;
  co2SavedKg: number;
  createdAt: string;
}

export interface TripAnalyticsResponse {
  summary: {
    totalDistanceKm: number;
    totalTripsCount: number;
    totalEnergyUsedKwh: number;
    totalCostIncurred: number;
    totalIceCostBaseline: number;
    totalFinancialSavings: number;
    totalCo2SavedKg: number;
    treesPlantedEquivalent: number;
    averageEfficiencyWhKm: number;
    averageCostPerKm: number;
  };
  timeSeries: {
    date: string;
    distanceKm: number;
    energyUsedKwh: number;
    costIncurred: number;
    co2SavedKg: number;
  }[];
}
