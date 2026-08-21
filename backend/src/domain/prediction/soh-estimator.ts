import { BatteryHealthResponse, BatteryHealthLogDto, DegradationBreakdown } from '@safarai/types';

export interface SohEstimatorInput {
  vehicleId: string;
  nominalCapacityKwh: number;
  logs: BatteryHealthLogDto[];
}

export class SohEstimator {
  public static CYCLE_AGING_RATE_PERCENT = 0.018; // ~20% loss after 1,100 equivalent full cycles
  public static FAST_CHARGE_STRESS_RATE_PERCENT = 0.045; // Localized lithium plating & heat stress per DCFC
  public static THERMAL_STRESS_RATE_PERCENT = 0.0035; // Accelerated SEI growth per hour > 35°C
  public static EXTREME_DWELL_RATE_PERCENT = 0.002; // Dwell at 100% or < 10% SOC

  /**
   * Calculates SOH degradation breakdown and estimated current SOH percent
   */
  public static estimate(input: SohEstimatorInput): BatteryHealthResponse {
    if (input.logs.length === 0) {
      // Baseline new vehicle
      return {
        vehicleId: input.vehicleId,
        currentSohPercent: 100.0,
        nominalCapacityKwh: input.nominalCapacityKwh,
        currentUsableCapacityKwh: input.nominalCapacityKwh * 0.92,
        estimatedRemainingLifetimeKm: 250000,
        totalFastChargeSessions: 0,
        fastChargeRatioPercent: 0,
        avgOperatingTempC: 25.0,
        degradationBreakdown: {
          cycleAgingLossPercent: 0,
          fastChargeStressLossPercent: 0,
          thermalStressLossPercent: 0,
          extremeDwellLossPercent: 0,
        },
        actionableTips: [
          'Keep standard daily charging limit to 80% to prolong battery life.',
          'Prefer AC Level-2 overnight charging over DC fast charging for routine commutes.',
        ],
        historicalLogs: [],
      };
    }

    // Sort logs chronologically
    const sorted = [...input.logs].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
    );

    const latest = sorted[sorted.length - 1];

    const cycleLoss = latest.totalChargeCycles * this.CYCLE_AGING_RATE_PERCENT;
    const fastChargeLoss = latest.fastChargeCount * this.FAST_CHARGE_STRESS_RATE_PERCENT;
    const thermalLoss = latest.highTempExposureHrs * this.THERMAL_STRESS_RATE_PERCENT;
    const dwellLoss = Math.min(5.0, latest.totalChargeCycles * 0.002);

    const totalDegradation = cycleLoss + fastChargeLoss + thermalLoss + dwellLoss;
    const calculatedSoh = Math.max(60.0, Math.min(100.0, 100.0 - totalDegradation));
    const finalSoh = Math.round(calculatedSoh * 10) / 10;

    const usableCapacity = Math.round(input.nominalCapacityKwh * (finalSoh / 100.0) * 0.92 * 10) / 10;

    // Remaining lifetime estimate (assuming 70% SOH end-of-life)
    const remainingSohBudget = Math.max(0, finalSoh - 70.0);
    const estimatedRemainingLifetimeKm = Math.round((remainingSohBudget / 30.0) * 200000);

    const fastChargeRatio =
      latest.totalChargeCycles > 0
        ? Math.round((latest.fastChargeCount / latest.totalChargeCycles) * 100)
        : 0;

    const breakdown: DegradationBreakdown = {
      cycleAgingLossPercent: Math.round(cycleLoss * 100) / 100,
      fastChargeStressLossPercent: Math.round(fastChargeLoss * 100) / 100,
      thermalStressLossPercent: Math.round(thermalLoss * 100) / 100,
      extremeDwellLossPercent: Math.round(dwellLoss * 100) / 100,
    };

    const actionableTips = this.generateActionableTips(breakdown, fastChargeRatio, latest.avgTemperatureC);

    return {
      vehicleId: input.vehicleId,
      currentSohPercent: finalSoh,
      nominalCapacityKwh: input.nominalCapacityKwh,
      currentUsableCapacityKwh: usableCapacity,
      estimatedRemainingLifetimeKm,
      totalFastChargeSessions: latest.fastChargeCount,
      fastChargeRatioPercent: fastChargeRatio,
      avgOperatingTempC: latest.avgTemperatureC,
      degradationBreakdown: breakdown,
      actionableTips,
      historicalLogs: sorted,
    };
  }

  private static generateActionableTips(
    breakdown: DegradationBreakdown,
    fastChargeRatio: number,
    avgTempC: number
  ): string[] {
    const tips: string[] = [];

    if (fastChargeRatio > 35) {
      tips.push(
        `High DC Fast Charging ratio (${fastChargeRatio}%). Shifting 20% of sessions to AC Type-2 can reduce annual degradation by ~1.2%.`
      );
    } else {
      tips.push('Excellent charging profile: low DC fast charge ratio is preserving cell anode health.');
    }

    if (avgTempC > 35 || breakdown.thermalStressLossPercent > 2.0) {
      tips.push(
        'Elevated thermal exposure detected (>35°C). Avoid parking in direct sunlight immediately following heavy fast-charging.'
      );
    }

    if (tips.length < 2) {
      tips.push('Set your in-car maximum charge limit to 80% for routine daily commuting.');
    }

    return tips;
  }
}
