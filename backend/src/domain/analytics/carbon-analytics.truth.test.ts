import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { carbonAnalyticsService } from '../../services/carbon-analytics.service.js';
import { prisma } from '../../db/prisma.js';

// Hermetic: no Redis connection from importing trip-access. Vitest hoists vi.mock above the imports.
vi.mock('../../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-G1 (D3): trip-summary figures are reported, estimated (flagged) or UNKNOWN (null). Elevation and
// regeneration are never assumed, and an estimate never overwrites the stored trip as if it were measured.

const USER = 'aaaaaaaa-0000-4000-8000-00000000000a';
const TRIP = 'a1a1a1a1-0000-4000-8000-0000000000a1';
let tripCounter = 0;
const freshTripId = () => `d3d3d3d3-0000-4000-8000-${String(++tripCounter).padStart(12, '0')}`;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('energy metrics: reported, estimated or unknown', () => {
  it('reported regeneration and elevation pass through; efficiency comes from reported energy', () => {
    const m = carbonAnalyticsService.calculateEnergyMetrics(200, 30, 4.25, 900, 850);

    expect(m).toEqual({
      energyUsedKwh: 30,
      energyUsedSource: 'REPORTED',
      regenEnergyKwh: 4.25,
      elevationGainMeters: 900,
      elevationLossMeters: 850,
      efficiencyKwhPer100Km: 15,
    });
  });

  it('reported zero values stay zero (known), not unknown', () => {
    const m = carbonAnalyticsService.calculateEnergyMetrics(50, 8, 0, 0, 0);
    expect(m).toMatchObject({ regenEnergyKwh: 0, elevationGainMeters: 0, elevationLossMeters: 0 });
  });

  it('a zero distance gives no efficiency, never a fallback constant', () => {
    expect(carbonAnalyticsService.calculateEnergyMetrics(0, 5).efficiencyKwhPer100Km).toBeNull();
  });
});

describe('derived carbon and financial figures carry the energy distinction', () => {
  it('estimated energy is flagged through carbon and cost', () => {
    const energy = carbonAnalyticsService.calculateEnergyMetrics(100);
    const carbon = carbonAnalyticsService.calculateEsgBenchmark(100, energy.energyUsedKwh, 'EV', energy.regenEnergyKwh, energy.energyUsedSource);
    const cost = carbonAnalyticsService.calculateFinancialSavings(100, undefined, 'EV', energy.energyUsedKwh);

    expect(carbon).toMatchObject({ method: 'MODELLED_ESTIMATE', energyInputSource: 'ESTIMATED' });
    expect(cost).toMatchObject({ iceCostBaselineMethod: 'MODELLED_ESTIMATE', actualCostSource: 'ESTIMATED' });
  });

  it('a reported cost is REPORTED even when energy was estimated', () => {
    const cost = carbonAnalyticsService.calculateFinancialSavings(100, 950, 'EV', undefined);
    expect(cost).toMatchObject({ actualCostIncurredInr: 950, actualCostSource: 'REPORTED' });
  });

  it('a petrol trip has no EV energy input; its cost is the modelled estimate', () => {
    const carbon = carbonAnalyticsService.calculateEsgBenchmark(100, 0, 'PETROL', null);
    const cost = carbonAnalyticsService.calculateFinancialSavings(100, undefined, 'PETROL');
    expect(carbon.energyInputSource).toBeNull();
    expect(cost.actualCostSource).toBe('ESTIMATED');
  });

  it('unknown regeneration is no recovery: grid emissions use the full energy', () => {
    const unknownRegen = carbonAnalyticsService.calculateEsgBenchmark(100, 20, 'EV', null);
    const noRegen = carbonAnalyticsService.calculateEsgBenchmark(100, 20, 'EV', 0);
    expect(unknownRegen.evGridEmissionsKg).toBe(noRegen.evGridEmissionsKg);
  });
});

describe('a summary never contains a fabricated corridor', () => {
  it('without elevation or regeneration inputs those figures are null and no corridor constant appears', async () => {
    const summary = await carbonAnalyticsService.getPostTripSummary(freshTripId(), { distanceKm: 150, durationMinutes: 180 });

    expect(summary.energyMetrics).toMatchObject({
      energyUsedSource: 'ESTIMATED',
      regenEnergyKwh: null,
      elevationGainMeters: null,
      elevationLossMeters: null,
      efficiencyKwhPer100Km: null,
    });
    expect(summary.milestones.highestElevationReachedMeters).toBeNull();
    expect(summary.milestones.summaryReference).toMatch(/^SAFAR-SUM-/);
    const json = JSON.stringify(summary);
    expect(json).not.toMatch(/\b640\b|\b580\b|certificate|SAFAR-ESG/i);
  });
});

describe('completeTrip stores only reported figures', () => {
  beforeEach(() => {
    vi.spyOn(prisma.tripExpense, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([{ id: TRIP }]);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (run: (tx: typeof prisma) => Promise<unknown>) => run(prisma)) as never);
  });

  const ownTrip = () =>
    vi.spyOn(prisma.trip, 'findFirst').mockResolvedValue({
      id: TRIP,
      userId: USER,
      // DEC-068: post-trip metrics are written only for a finished trip.
      status: 'COMPLETED',
      sourceIntentId: null,
      startLocationName: 'Bengaluru',
      endLocationName: 'Mysuru',
    } as never);

  it('estimated energy, cost and carbon never overwrite the stored trip', async () => {
    ownTrip();
    const update = vi.spyOn(prisma.trip, 'update').mockResolvedValue({} as never);

    const summary = await carbonAnalyticsService.completeTrip(USER, { tripId: TRIP, distanceKm: 150, durationMinutes: 180, vehicleMode: 'EV' });

    expect(summary.energyMetrics.energyUsedSource).toBe('ESTIMATED');
    const data = (update.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(String(data.distanceKm)).toBe('150');
    expect(data).toEqual({ distanceKm: data.distanceKm, durationMinutes: 180, avgSpeedKmh: 50, completionVehicleMode: 'EV' });
  });

  it('reported energy and cost are stored, with the carbon modelled from them', async () => {
    ownTrip();
    const update = vi.spyOn(prisma.trip, 'update').mockResolvedValue({} as never);

    const summary = await carbonAnalyticsService.completeTrip(USER, {
      tripId: TRIP,
      distanceKm: 150,
      durationMinutes: 180,
      vehicleMode: 'EV',
      energyUsedKwh: 21,
      actualCostIncurredInr: 400,
    });

    const data = (update.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      energyUsedKwh: 21,
      costIncurred: 400,
      co2SavedKg: summary.carbonMetrics.co2SavedKg,
      iceCostBaseline: summary.financialSavings.iceCostBaselineInr,
    });
  });
});
