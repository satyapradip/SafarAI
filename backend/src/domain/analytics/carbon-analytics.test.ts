import { describe, it, expect } from 'vitest';
import { carbonAnalyticsService } from '../../services/carbon-analytics.service.js';
import { expenseService } from '../../services/expense.service.js';

describe('CarbonAnalyticsService (Phase 6A: ESG & Carbon Offset Benchmark Engine)', () => {
  it('should accurately calculate ICE vs EV emissions and trees offset equivalent', () => {
    const distanceKm = 164; // Mumbai - Pune
    const energyUsedKwh = 23.8;
    const regenKwh = 4.4;

    const esg = carbonAnalyticsService.calculateEsgBenchmark(
      distanceKm,
      energyUsedKwh,
      'EV',
      regenKwh
    );

    // ICE: 164 * 0.192 = 31.49 kg CO2
    expect(esg.iceBaselineEmissionsKg).toBe(31.49);

    // EV Net Grid: (23.8 - 4.4 * 0.5) * 0.716 = 21.6 * 0.716 = 15.47 kg CO2
    expect(esg.evGridEmissionsKg).toBeLessThan(esg.iceBaselineEmissionsKg);
    expect(esg.co2SavedKg).toBeGreaterThan(15);
    expect(esg.treesEquivalent).toBeGreaterThan(0.5);
    expect(esg.carbonTierBadge).toBe('GROVE');
    expect(esg.carbonTierName).toBe('Grove Guardian');
  });

  it('should award Earth Vanguard badge for ultra-long clean distance journeys', () => {
    const longDistanceKm = 850; // Mumbai to Goa round-trip
    const energyKwh = 115;
    const regenKwh = 18;

    const esg = carbonAnalyticsService.calculateEsgBenchmark(
      longDistanceKm,
      energyKwh,
      'EV',
      regenKwh
    );

    // 850 * 0.192 = 163.2 kg CO2 vs ~75.9 kg CO2 EV => ~87 kg saved
    expect(esg.co2SavedKg).toBeGreaterThanOrEqual(75);
    expect(esg.carbonTierBadge).toBe('EARTH_GUARDIAN');
    expect(esg.carbonTierName).toBe('Earth Vanguard');
    expect(esg.treesEquivalent).toBeGreaterThanOrEqual(3.5);
  });

  it('should return 0 carbon savings when vehicle mode is PETROL', () => {
    const distanceKm = 164;
    const esg = carbonAnalyticsService.calculateEsgBenchmark(distanceKm, 0, 'PETROL', 0);

    expect(esg.co2SavedKg).toBe(0);
    expect(esg.treesEquivalent).toBe(0);
    expect(esg.carbonTierBadge).toBe('SAPLING');
  });

  it('should calculate accurate financial savings (EV vs Petrol ₹/km)', () => {
    const distanceKm = 164;
    const energyUsedKwh = 23.8;

    const savings = carbonAnalyticsService.calculateFinancialSavings(
      distanceKm,
      undefined,
      'EV',
      energyUsedKwh
    );

    // ICE fuel: (164 / 14) * 104.5 = ~₹1,224
    expect(savings.iceCostBaselineInr).toBeGreaterThan(1200);

    // EV charging: 23.8 * 14.5 = ~₹345
    expect(savings.actualCostIncurredInr).toBeLessThan(400);

    // Net savings: ~₹879
    expect(savings.netFinancialSavingsInr).toBeGreaterThan(800);
    expect(savings.percentageSaved).toBeGreaterThanOrEqual(70);
  });

  // R1-G1: this test previously asserted a Western Ghats corridor nobody reported (18.5 % regen, 640 m /
  // 580 m elevation, 14.5 kWh/100 km). Without reported values those figures are UNKNOWN, and the energy
  // used is a flagged planning estimate.
  it('reports no regeneration, elevation or efficiency that were not supplied; energy is a flagged estimate', () => {
    const distanceKm = 164;
    const energyMetrics = carbonAnalyticsService.calculateEnergyMetrics(distanceKm);

    expect(energyMetrics.energyUsedKwh).toBeGreaterThan(20);
    expect(energyMetrics.energyUsedSource).toBe('ESTIMATED');
    expect(energyMetrics.regenEnergyKwh).toBeNull();
    expect(energyMetrics.elevationGainMeters).toBeNull();
    expect(energyMetrics.elevationLossMeters).toBeNull();
    expect(energyMetrics.efficiencyKwhPer100Km).toBeNull();
  });

  it('should integrate live group expense settlements and issue a summary reference (not a certificate)', async () => {
    const tripId = `test-trip-${Date.now()}`;

    // Add sample group expenses
    expenseService.addExpense({
      tripId,
      title: 'Khandala Food Mall Lunch',
      amount: 1200,
      category: 'FOOD',
      paidByTravelerId: 'user-satya',
      paidByTravelerName: 'Satya',
      splitType: 'EQUAL',
      shares: [
        { travelerId: 'user-satya', travelerName: 'Satya', shareAmount: 600 },
        { travelerId: 'user-rahul', travelerName: 'Rahul', shareAmount: 600 },
      ],
    });

    expenseService.addExpense({
      tripId,
      title: 'Tata Power 60kW DC Fast Charging',
      amount: 380,
      category: 'CHARGING',
      paidByTravelerId: 'user-rahul',
      paidByTravelerName: 'Rahul',
      splitType: 'EQUAL',
      shares: [
        { travelerId: 'user-satya', travelerName: 'Satya', shareAmount: 190 },
        { travelerId: 'user-rahul', travelerName: 'Rahul', shareAmount: 190 },
      ],
    });

    // R1-E: a summary needs the trip's real distance and duration; no default duration is assumed.
    const summary = await carbonAnalyticsService.getPostTripSummary(tripId, {
      distanceKm: 164,
      durationMinutes: 185,
      vehicleMode: 'EV',
      originName: 'Mumbai BKC',
      destinationName: 'Pune Hinjewadi',
    });

    expect(summary.tripId).toBe(tripId);
    expect(summary.expenseSettlement.totalSpentInr).toBe(1580);
    expect(summary.expenseSettlement.settlementDebts).toHaveLength(1);
    expect(summary.expenseSettlement.settlementDebts[0].from).toBe('Rahul');
    expect(summary.expenseSettlement.settlementDebts[0].to).toBe('Satya');
    expect(summary.expenseSettlement.settlementDebts[0].amount).toBe(410);

    // Milestones and a summary reference (R1-G1: nothing is verified, so it is not a certificate)
    expect(summary.milestones.summaryReference).toMatch(/^SAFAR-SUM-[A-F0-9]{12}$/);
    expect(summary.milestones).not.toHaveProperty('certificateId');
    expect(summary.milestones.highestElevationReachedMeters).toBeNull();
    // R1-E: no stops were recorded, so none are invented (previously 3 named Mumbai-Pune stops).
    expect(summary.milestones.scenicStops).toEqual([]);
    expect(summary.milestones.stopsVisitedCount).toBe(0);
  });
});
