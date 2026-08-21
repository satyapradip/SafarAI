import { z } from 'zod';

export const batteryLogIngestSchema = z.object({
  sohPercent: z.number().min(0).max(100),
  fastChargeCount: z.number().int().min(0),
  totalChargeCycles: z.number().int().min(0),
  avgTemperatureC: z.number().min(-30).max(70),
  highTempExposureHrs: z.number().min(0).default(0),
});

export type BatteryLogIngestRequest = z.infer<typeof batteryLogIngestSchema>;

export interface BatteryHealthLogDto {
  id: string;
  vehicleId: string;
  sohPercent: number;
  fastChargeCount: number;
  totalChargeCycles: number;
  avgTemperatureC: number;
  highTempExposureHrs: number;
  recordedAt: string;
}

export interface DegradationBreakdown {
  cycleAgingLossPercent: number;
  fastChargeStressLossPercent: number;
  thermalStressLossPercent: number;
  extremeDwellLossPercent: number;
}

export interface BatteryHealthResponse {
  vehicleId: string;
  currentSohPercent: number;
  nominalCapacityKwh: number;
  currentUsableCapacityKwh: number;
  estimatedRemainingLifetimeKm: number;
  totalFastChargeSessions: number;
  fastChargeRatioPercent: number;
  avgOperatingTempC: number;
  degradationBreakdown: DegradationBreakdown;
  actionableTips: string[];
  historicalLogs: BatteryHealthLogDto[];
}
