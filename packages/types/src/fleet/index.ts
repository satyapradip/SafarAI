import { z } from 'zod';
import { ConnectorType } from '../enums.js';

export interface FleetVehicleTelemetryDto {
  id: string;
  vehicleId: string;
  make: string;
  model: string;
  year: number;
  assignedDriverId?: string | null;
  assignedDriverName?: string | null;
  currentSocPercent: number;
  sohPercent: number;
  batteryCapacityKwh: number;
  odometerKm: number;
  isCurrentlyCharging: boolean;
  preferredConnector: ConnectorType;
  lastUpdated: string;
}

export interface FleetOverviewResponse {
  fleetId: string;
  fleetName: string;
  metrics: {
    totalVehicles: number;
    activeOnRoadCount: number;
    chargingCount: number;
    lowBatteryCount: number; // SOC < 20%
    averageFleetSocPercent: number;
    averageFleetSohPercent: number;
    totalDistanceTraveledKm: number;
    totalFleetCo2AvoidedKg: number;
    totalFleetEnergyConsumedKwh: number;
    totalChargingExpenditure: number;
  };
  vehicles: FleetVehicleTelemetryDto[];
}

export const addFleetVehicleSchema = z.object({
  make: z.string().min(2).max(50),
  model: z.string().min(2).max(50),
  year: z.number().int().min(2010).max(2030),
  batteryCapacityKwh: z.number().positive(),
  currentSocPercent: z.number().min(0).max(100).default(100),
  preferredConnector: z.string(),
  assignedUserId: z.string().uuid().optional(),
});

export type AddFleetVehicleRequest = z.infer<typeof addFleetVehicleSchema>;
