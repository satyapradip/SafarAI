import { describe, it, expect } from 'vitest';
import type { BatteryHealthEstimate, BatteryHealthUnknown } from '@safarai/types';
import { BATTERY_STATE_COPY, deriveBatteryHealthState } from './battery-health-state';

const unknown: BatteryHealthUnknown = {
  healthStatus: 'UNKNOWN',
  reason: 'NO_BATTERY_HISTORY',
  vehicleId: 'v1',
  nominalCapacityKwh: 30,
  historicalLogs: [],
};

const estimate: BatteryHealthEstimate = {
  healthStatus: 'ESTIMATED',
  vehicleId: 'v1',
  currentSohPercent: 97.1,
  nominalCapacityKwh: 30,
  currentUsableCapacityKwh: 26.8,
  estimatedRemainingLifetimeKm: 180000,
  totalFastChargeSessions: 3,
  fastChargeRatioPercent: 8,
  avgOperatingTempC: 28,
  degradationBreakdown: {
    cycleAgingLossPercent: 0.7,
    fastChargeStressLossPercent: 0.1,
    thermalStressLossPercent: 0,
    extremeDwellLossPercent: 0.1,
  },
  actionableTips: [],
  historicalLogs: [
    {
      id: 'l1',
      vehicleId: 'v1',
      sohPercent: 97.1,
      fastChargeCount: 3,
      totalChargeCycles: 40,
      avgTemperatureC: 28,
      highTempExposureHrs: 1,
      recordedAt: '2026-10-01T00:00:00.000Z',
    },
  ],
};

describe('battery health view (R0: health is unknown without recorded history)', () => {
  it('shows health as unknown when the backend reports no battery history', () => {
    const view = deriveBatteryHealthState({ vehiclesLoaded: true, vehicleCount: 1, health: unknown, healthFailed: false });
    expect(view.kind).toBe('NO_HISTORY');
    expect(BATTERY_STATE_COPY.NO_HISTORY.title).toBe('Battery health unknown');
  });

  it('does not treat an estimate without recorded logs as known health', () => {
    const view = deriveBatteryHealthState({
      vehiclesLoaded: true,
      vehicleCount: 1,
      health: { ...estimate, currentSohPercent: 100, historicalLogs: [] },
      healthFailed: false,
    });
    expect(view.kind).toBe('NO_HISTORY');
  });

  it('reports no vehicle instead of substituting a fallback vehicle', () => {
    expect(deriveBatteryHealthState({ vehiclesLoaded: true, vehicleCount: 0, health: null, healthFailed: false }).kind).toBe('NO_VEHICLE');
  });

  it('reports unavailable when vehicles or health could not be loaded', () => {
    expect(deriveBatteryHealthState({ vehiclesLoaded: false, vehicleCount: 0, health: null, healthFailed: false }).kind).toBe('UNAVAILABLE');
    expect(deriveBatteryHealthState({ vehiclesLoaded: true, vehicleCount: 1, health: null, healthFailed: true }).kind).toBe('UNAVAILABLE');
  });

  it('shows an estimate only when it rests on recorded logs, preserving them', () => {
    const view = deriveBatteryHealthState({ vehiclesLoaded: true, vehicleCount: 1, health: estimate, healthFailed: false });
    expect(view.kind).toBe('ESTIMATED');
    if (view.kind === 'ESTIMATED') expect(view.health.historicalLogs).toHaveLength(1);
  });
});
