import { z } from 'zod';
import { ConnectorType } from '../enums.js';

export const routePlanRequestSchema = z.object({
  origin: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    name: z.string().optional(),
  }),
  destination: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    name: z.string().optional(),
  }),
  vehicleId: z.string().uuid().optional(),
  currentSocPercent: z.number().min(5).max(100).default(80),
  batteryCapacityKwh: z.number().positive().default(60),
  baseConsumptionKwhKm: z.number().positive().default(0.15),
  ambientTemperatureC: z.number().min(-30).max(60).default(25),
  hvacActive: z.boolean().default(true),
  targetCabinTempC: z.number().min(16).max(30).default(22),
  payloadKg: z.number().min(0).max(1000).default(150),
  safetyMarginPercent: z.number().min(5).max(30).default(15),
});

export type RoutePlanRequest = z.infer<typeof routePlanRequestSchema>;

export interface RouteWaypoint {
  latitude: number;
  longitude: number;
  elevationMeters: number;
  distanceFromStartKm: number;
  estimatedSocPercent: number;
  speedKmh: number;
}

export interface ChargingStopRecommendation {
  stationId: string;
  stationName: string;
  networkName: string;
  latitude: number;
  longitude: number;
  detourDistanceKm: number;
  arrivalSocPercent: number;
  targetSocPercent: number;
  estimatedChargeMinutes: number;
  chargerPowerKw: number;
  connectorType: ConnectorType;
  tariffPerKwh: number;
  estimatedCost: number;
}

export interface RoutePlanResponse {
  totalDistanceKm: number;
  totalDurationMinutes: number;
  netEnergyConsumedKwh: number;
  departureSocPercent: number;
  projectedArrivalSocPercent: number;
  isChargingRequired: boolean;
  chargingStops: ChargingStopRecommendation[];
  elevationProfile: {
    totalElevationGainMeters: number;
    totalElevationLossMeters: number;
    maxElevationMeters: number;
    minElevationMeters: number;
  };
  waypoints: RouteWaypoint[];
  routePolylineGeoJson: {
    type: 'LineString';
    coordinates: [number, number][]; // [longitude, latitude]
  };
  breakdown: {
    aerodynamicEnergyKwh: number;
    rollingResistanceEnergyKwh: number;
    elevationNetEnergyKwh: number;
    regenerativeRecoveryKwh: number;
    hvacAuxiliaryEnergyKwh: number;
  };
}

export interface VehicleDto {
  id: string;
  userId?: string;
  fleetId?: string | null;
  make: string;
  model: string;
  year: number;
  batteryCapacityKwh: number;
  usableCapacityKwh: number;
  currentSocPercent: number;
  preferredConnector: ConnectorType | string;
  baseConsumptionKwhKm: number;
  odometerKm: number;
  createdAt?: string;
  updatedAt?: string;
}
