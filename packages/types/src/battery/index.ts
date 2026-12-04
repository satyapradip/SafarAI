import { z } from 'zod';

export const batteryLogIngestSchema = z.object({
  sohPercent: z.number().min(0).max(100),
  // Upper bounds (R1-E) keep values inside the database columns (int, Decimal(6,1)).
  fastChargeCount: z.number().int().min(0).max(1_000_000),
  totalChargeCycles: z.number().int().min(0).max(1_000_000),
  avgTemperatureC: z.number().min(-30).max(70),
  highTempExposureHrs: z.number().min(0).max(99_999).default(0),
}).refine((log) => log.fastChargeCount <= log.totalChargeCycles, {
  path: ['fastChargeCount'], message: 'Fast-charge count cannot exceed total charge cycles',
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

/**
 * Battery health status (R0).
 * - ESTIMATED: a model estimate derived from at least one recorded battery log.
 * - UNKNOWN: no battery log is recorded, so no health value exists. Nothing is assumed (no 100% SOH).
 */
export const BatteryHealthStatusEnum = {
  ESTIMATED: 'ESTIMATED',
  UNKNOWN: 'UNKNOWN',
} as const;
export type BatteryHealthStatus = (typeof BatteryHealthStatusEnum)[keyof typeof BatteryHealthStatusEnum];

/** Health is unknown: no recorded battery history. Only the vehicle's own facts are returned. */
export interface BatteryHealthUnknown {
  healthStatus: 'UNKNOWN';
  reason: 'NO_BATTERY_HISTORY';
  vehicleId: string;
  nominalCapacityKwh: number;
  historicalLogs: BatteryHealthLogDto[];
}

export type BatteryHealthResponse = BatteryHealthEstimate | BatteryHealthUnknown;

/** A model estimate from recorded battery logs; `historicalLogs` holds the recorded values. */
export interface BatteryHealthEstimate {
  healthStatus: 'ESTIMATED';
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

// ==========================================
// Fleet battery matrix (GET /battery/fleet/:fleetId), R1-G2
// ==========================================

/**
 * A fleet vehicle's battery status from its latest recorded battery log only.
 * UNKNOWN: there is not enough recorded evidence to classify it (no log, or the thermal evidence needed to
 * call it OPTIMAL is missing). It is never treated as healthy.
 */
export const FleetBatteryStatusTierEnum = {
  OPTIMAL: 'OPTIMAL',
  MODERATE_DEGRADATION: 'MODERATE_DEGRADATION',
  ATTENTION_REQUIRED: 'ATTENTION_REQUIRED',
  UNKNOWN: 'UNKNOWN',
} as const;
export type FleetBatteryStatusTier = (typeof FleetBatteryStatusTierEnum)[keyof typeof FleetBatteryStatusTierEnum];

/** One fleet vehicle. Every battery figure is from its latest battery log; null = UNKNOWN (no value recorded). */
export interface FleetBatteryVehicleDto {
  vehicleId: string;
  make: string;
  model: string;
  year: number;
  odometerKm: number;
  /** SOH of the latest battery log; null when the vehicle has no battery log. */
  currentSohPercent: number | null;
  /** Fast charges / total cycles of the latest log; null when cycles are 0 or the counts are inconsistent. */
  fastChargeRatioPercent: number | null;
  /** Average temperature of the latest log; null when the vehicle has no battery log. */
  avgOperatingTempC: number | null;
  /** true: a recorded value breaches a limit; false: every input is known and within limits; null: unknown. */
  thermalStressAlert: boolean | null;
  statusTier: FleetBatteryStatusTier;
  /** When the latest battery log was recorded (ISO); null when there is none. */
  measuredAt: string | null;
}

export interface FleetBatteryMatrixDto {
  fleetId: string;
  totalVehicles: number;
  /** Vehicles with at least one battery log (a known SOH). */
  measuredVehiclesCount: number;
  /** Mean SOH over measured vehicles only; null when no vehicle is measured. */
  avgFleetSohPercent: number | null;
  /** Vehicles whose recorded values breach a limit (ATTENTION_REQUIRED). Unknown is never counted. */
  highRiskVehiclesCount: number;
  /** Measured vehicles by SOH, worst first; vehicles with unknown SOH last. */
  vehicles: FleetBatteryVehicleDto[];
}
