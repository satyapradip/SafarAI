import { BatteryHealthEstimate, BatteryHealthResponse } from '@safarai/types';

/**
 * What the Battery page may show (R0 containment).
 * - NO_VEHICLE: the account has no vehicle (or the visitor is signed out).
 * - UNAVAILABLE: vehicles or battery health could not be loaded.
 * - NO_HISTORY: no battery log is recorded; health is UNKNOWN and no value is shown.
 * - ESTIMATED: a model estimate from at least one recorded battery log.
 */
export type BatteryHealthViewState =
  | { kind: 'NO_VEHICLE' }
  | { kind: 'UNAVAILABLE' }
  | { kind: 'NO_HISTORY' }
  | { kind: 'ESTIMATED'; health: BatteryHealthEstimate };

export function deriveBatteryHealthState(input: {
  vehiclesLoaded: boolean;
  vehicleCount: number;
  health: BatteryHealthResponse | null;
  healthFailed: boolean;
}): BatteryHealthViewState {
  if (!input.vehiclesLoaded) return { kind: 'UNAVAILABLE' };
  if (input.vehicleCount === 0) return { kind: 'NO_VEHICLE' };
  if (input.healthFailed || !input.health) return { kind: 'UNAVAILABLE' };
  // Defensive: an estimate without recorded logs is not treated as known health.
  if (input.health.healthStatus !== 'ESTIMATED' || input.health.historicalLogs.length === 0) {
    return { kind: 'NO_HISTORY' };
  }
  return { kind: 'ESTIMATED', health: input.health };
}

export const BATTERY_STATE_COPY: Record<Exclude<BatteryHealthViewState['kind'], 'ESTIMATED'>, { title: string; body: string }> = {
  NO_VEHICLE: {
    title: 'No vehicle added',
    body: 'Battery health needs a vehicle on your account. No vehicle is recorded yet.',
  },
  UNAVAILABLE: {
    title: 'Battery data unavailable',
    body: 'Battery health could not be loaded. Nothing is shown in its place.',
  },
  NO_HISTORY: {
    title: 'Battery health unknown',
    body: 'No battery logs are recorded for this vehicle, and live vehicle telemetry is not connected, so battery health is unknown.',
  },
};
