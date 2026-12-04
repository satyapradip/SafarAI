import { describe, expect, it } from 'vitest';
import type { BatteryHealthEstimate, BatteryHealthLogDto } from '@safarai/types';
import { batteryEstimateView, formatOneDecimal, recordedFacts, relativeAge } from './battery-view';

const log = (over: Partial<BatteryHealthLogDto> = {}): BatteryHealthLogDto => ({
  id: 'l1',
  vehicleId: 'v1',
  sohPercent: 96.7,
  fastChargeCount: 3,
  totalChargeCycles: 40,
  avgTemperatureC: 28,
  highTempExposureHrs: 1,
  recordedAt: '2026-10-01T00:00:00.000Z',
  ...over,
});

const estimate = (logs: BatteryHealthLogDto[], over: Partial<BatteryHealthEstimate> = {}): BatteryHealthEstimate => ({
  healthStatus: 'ESTIMATED',
  vehicleId: 'v1',
  currentSohPercent: 97.1,
  nominalCapacityKwh: 30.2,
  currentUsableCapacityKwh: 27,
  estimatedRemainingLifetimeKm: 180000,
  totalFastChargeSessions: 3,
  fastChargeRatioPercent: 0,
  avgOperatingTempC: 28,
  degradationBreakdown: { cycleAgingLossPercent: 0, fastChargeStressLossPercent: 0, thermalStressLossPercent: 0, extremeDwellLossPercent: 0 },
  actionableTips: ['Excellent charging profile: low DC fast charge ratio is preserving cell anode health.'],
  historicalLogs: logs,
  ...over,
});

describe('battery view: recorded values and model estimates stay apart', () => {
  it('uses the newest log as the latest recorded facts and lists history newest first', () => {
    const older = log({ id: 'a', recordedAt: '2026-09-01T00:00:00.000Z', sohPercent: 98 });
    const newer = log({ id: 'b', recordedAt: '2026-10-15T00:00:00.000Z', sohPercent: 96 });
    const view = batteryEstimateView(estimate([older, newer]))!;
    expect(view.latest.sohPercent).toBe(96);
    expect(view.history.map((h) => h.recordedAt)).toEqual([newer.recordedAt, older.recordedAt]);
    expect(view.logCount).toBe(2);
    expect(view.modelSohPercent).toBe(97.1);
  });

  it('never surfaces the remaining-lifetime projection or the rule tips', () => {
    const serialized = JSON.stringify(batteryEstimateView(estimate([log()])));
    expect(serialized).not.toContain('180000');
    expect(serialized).not.toContain('Excellent');
  });

  it('computes the fast-charge share only with recorded cycles (no fabricated 0 %)', () => {
    expect(recordedFacts(log({ totalChargeCycles: 0, fastChargeCount: 0 })).fastChargeSharePercent).toBeNull();
    expect(recordedFacts(log({ totalChargeCycles: 40, fastChargeCount: 10 })).fastChargeSharePercent).toBe(25);
    expect(recordedFacts(log({ totalChargeCycles: 4, fastChargeCount: 10 })).fastChargeSharePercent).toBeNull();
  });

  it('turns out-of-range or missing values into null, not zero', () => {
    const facts = recordedFacts(log({ sohPercent: 0, avgTemperatureC: Number.NaN, highTempExposureHrs: -1 }));
    expect(facts.sohPercent).toBeNull();
    expect(facts.avgTemperatureC).toBeNull();
    expect(facts.highTempExposureHrs).toBeNull();
    const view = batteryEstimateView(estimate([log()], { currentSohPercent: 140, currentUsableCapacityKwh: 0, nominalCapacityKwh: 0 }))!;
    expect(view.modelSohPercent).toBeNull();
    expect(view.estimatedUsableKwh).toBeNull();
    expect(view.ratedCapacityKwh).toBeNull();
  });

  it('keeps a recorded 0 °C average temperature (zero is a real reading there)', () => {
    expect(recordedFacts(log({ avgTemperatureC: 0 })).avgTemperatureC).toBe(0);
  });

  it('returns null for an estimate without logs', () => {
    expect(batteryEstimateView(estimate([]))).toBeNull();
  });
});

describe('relativeAge', () => {
  const now = new Date('2026-11-02T12:00:00.000Z');
  it.each([
    ['2026-11-02T08:00:00.000Z', 'today'],
    ['2026-11-01T08:00:00.000Z', 'yesterday'],
    ['2026-10-01T12:00:00.000Z', '32 days ago'],
    ['2026-06-01T12:00:00.000Z', '5 months ago'],
    ['2023-11-01T12:00:00.000Z', '3 years ago'],
    ['2026-12-01T12:00:00.000Z', ''],
    ['garbage', ''],
  ])('%s → %s', (iso, expected) => {
    expect(relativeAge(iso, now)).toBe(expected);
  });

  it('formats one decimal', () => {
    expect(formatOneDecimal(96.66)).toBe('96.7');
    expect(formatOneDecimal(97)).toBe('97');
  });
});
