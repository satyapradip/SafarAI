import { describe, it, expect, vi, afterEach } from 'vitest';
import type { FleetBatteryVehicleDto } from '@safarai/types';
import { batteryService, classifyFleetVehicle, compareFleetVehicles, type FleetLogFacts } from './battery.service.js';
import { prisma } from '../db/prisma.js';

// R1-G2 (D2): fleet battery figures come only from recorded battery logs. A vehicle without one is UNKNOWN
// (previously 98 % SOH, 50 cycles, 10 fast charges, 28 °C, OPTIMAL), and unknown never counts as healthy.

const MANAGER = { sub: 'dddddddd-0000-4000-8000-0000000000d1', role: 'FLEET_MANAGER' as const };
const FLEET = 'f1f1f1f1-0000-4000-8000-000000000001';
const AT = new Date('2026-10-01T08:00:00.000Z');

const log = (o: Partial<FleetLogFacts> = {}): FleetLogFacts => ({
  sohPercent: 95,
  fastChargeCount: 20,
  totalChargeCycles: 100,
  avgTemperatureC: 30,
  recordedAt: AT,
  ...o,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('classifyFleetVehicle', () => {
  it('no battery log: every figure is null and the status is UNKNOWN', () => {
    expect(classifyFleetVehicle(null)).toEqual({
      currentSohPercent: null,
      fastChargeRatioPercent: null,
      avgOperatingTempC: null,
      thermalStressAlert: null,
      statusTier: 'UNKNOWN',
      measuredAt: null,
    });
  });

  it('a fully known, healthy log is OPTIMAL with a known non-alerting thermal state', () => {
    expect(classifyFleetVehicle(log())).toEqual({
      currentSohPercent: 95,
      fastChargeRatioPercent: 20,
      avgOperatingTempC: 30,
      thermalStressAlert: false,
      statusTier: 'OPTIMAL',
      measuredAt: AT.toISOString(),
    });
  });

  it.each([
    ['zero cycles (indistinguishable from "not reported")', { totalChargeCycles: 0, fastChargeCount: 0 }],
    ['more fast charges than cycles', { totalChargeCycles: 10, fastChargeCount: 12 }],
  ])('%s: no fast-charge ratio, thermal unknown, a healthy SOH is UNKNOWN (not OPTIMAL)', (_label, counts) => {
    const r = classifyFleetVehicle(log(counts));
    expect(r.fastChargeRatioPercent).toBeNull();
    expect(r.thermalStressAlert).toBeNull();
    expect(r.statusTier).toBe('UNKNOWN');
    expect(r.currentSohPercent).toBe(95);
  });

  it('a known breach is reported even when another input is unknown', () => {
    const hot = classifyFleetVehicle(log({ avgTemperatureC: 40, totalChargeCycles: 0, fastChargeCount: 0 }));
    expect(hot).toMatchObject({ thermalStressAlert: true, statusTier: 'ATTENTION_REQUIRED', fastChargeRatioPercent: null });

    const fastCharged = classifyFleetVehicle(log({ fastChargeCount: 50, totalChargeCycles: 100 }));
    expect(fastCharged).toMatchObject({ fastChargeRatioPercent: 50, thermalStressAlert: true, statusTier: 'ATTENTION_REQUIRED' });
  });

  it('SOH thresholds apply to known SOH regardless of an unknown thermal state', () => {
    expect(classifyFleetVehicle(log({ sohPercent: 80, totalChargeCycles: 0 })).statusTier).toBe('ATTENTION_REQUIRED');
    expect(classifyFleetVehicle(log({ sohPercent: 88, totalChargeCycles: 0 })).statusTier).toBe('MODERATE_DEGRADATION');
    expect(classifyFleetVehicle(log({ sohPercent: 88 })).statusTier).toBe('MODERATE_DEGRADATION');
  });

  it('values exactly at a limit do not breach it', () => {
    expect(classifyFleetVehicle(log({ avgTemperatureC: 35, fastChargeCount: 40 }))).toMatchObject({
      thermalStressAlert: false,
      statusTier: 'OPTIMAL',
    });
    expect(classifyFleetVehicle(log({ sohPercent: 92 })).statusTier).toBe('OPTIMAL');
    expect(classifyFleetVehicle(log({ sohPercent: 85 })).statusTier).toBe('MODERATE_DEGRADATION');
  });
});

describe('compareFleetVehicles: unknown is never sorted as healthy', () => {
  const row = (vehicleId: string, currentSohPercent: number | null) => ({ vehicleId, currentSohPercent }) as FleetBatteryVehicleDto;

  it('worst measured SOH first, unknown last, ties by vehicle id', () => {
    const sorted = [row('e', null), row('b', 97), row('a', null), row('c', 80), row('d', 97)].sort(compareFleetVehicles);
    expect(sorted.map((r) => r.vehicleId)).toEqual(['c', 'b', 'd', 'a', 'e']);
  });
});

describe('getFleetBatteryMatrix', () => {
  type VehicleRow = { id: string; make: string; model: string; year: number; odometerKm: number; batteryHealthLogs: Array<Record<string, unknown>> };
  const vehicle = (id: string, logRow?: Partial<FleetLogFacts>): VehicleRow => ({
    id,
    make: 'Tata',
    model: 'Nexon EV',
    year: 2024,
    odometerKm: 1200,
    batteryHealthLogs: logRow ? [{ ...log(logRow) }] : [],
  });

  function fleetOf(vehicles: VehicleRow[]) {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ role: 'FLEET_MANAGER', fleetId: FLEET } as never);
    vi.spyOn(prisma.vehicle, 'findMany').mockResolvedValue(vehicles as never);
    return batteryService.getFleetBatteryMatrix(FLEET, MANAGER);
  }

  it('an empty fleet has no average (null), not 98 %', async () => {
    expect(await fleetOf([])).toEqual({
      fleetId: FLEET,
      totalVehicles: 0,
      measuredVehiclesCount: 0,
      avgFleetSohPercent: null,
      highRiskVehiclesCount: 0,
      vehicles: [],
    });
  });

  it('an entirely unlogged fleet is all UNKNOWN with no average and no invented figures', async () => {
    const m = await fleetOf([vehicle('v1'), vehicle('v2')]);

    expect(m).toMatchObject({ totalVehicles: 2, measuredVehiclesCount: 0, avgFleetSohPercent: null, highRiskVehiclesCount: 0 });
    expect(m.vehicles.every((v) => v.statusTier === 'UNKNOWN' && v.currentSohPercent === null)).toBe(true);
    const figures = JSON.stringify(m.vehicles.map(({ currentSohPercent, fastChargeRatioPercent, avgOperatingTempC }) => [currentSohPercent, fastChargeRatioPercent, avgOperatingTempC]));
    expect(figures).not.toMatch(/98|50|28|20/);
  });

  it('a mixed fleet averages measured vehicles only and counts only known breaches as high risk', async () => {
    const m = await fleetOf([
      vehicle('unlogged'),
      vehicle('healthy', { sohPercent: 96 }),
      vehicle('degraded', { sohPercent: 84 }),
      vehicle('partial', { sohPercent: 93, totalChargeCycles: 0, fastChargeCount: 0 }),
    ]);

    expect(m.totalVehicles).toBe(4);
    expect(m.measuredVehiclesCount).toBe(3);
    expect(m.avgFleetSohPercent).toBe(91); // (96 + 84 + 93) / 3, the unlogged vehicle excluded
    expect(m.highRiskVehiclesCount).toBe(1);
    expect(m.vehicles.map((v) => [v.vehicleId, v.statusTier])).toEqual([
      ['degraded', 'ATTENTION_REQUIRED'],
      ['partial', 'UNKNOWN'],
      ['healthy', 'OPTIMAL'],
      ['unlogged', 'UNKNOWN'],
    ]);
  });

  it('a database failure is 503, never an empty or healthy fleet', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ role: 'FLEET_MANAGER', fleetId: FLEET } as never);
    vi.spyOn(prisma.vehicle, 'findMany').mockRejectedValue(new Error('db down'));

    await expect(batteryService.getFleetBatteryMatrix(FLEET, MANAGER)).rejects.toMatchObject({
      statusCode: 503,
      code: 'BATTERY_DATA_UNAVAILABLE',
    });
  });
});
