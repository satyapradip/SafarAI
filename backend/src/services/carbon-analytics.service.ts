import crypto from 'crypto';
import {
  PostTripSummaryDto,
  CompleteTripInput,
  CarbonTierBadge,
  EnergyMetricsDto,
  CarbonMetricsDto,
  FinancialSavingsDto,
  ExpenseSettlementSummaryDto,
  JourneyMilestonesDto,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { expenseService } from './expense.service.js';
import { logger } from '../middleware/error.middleware.js';

// Physical and Economic Constants for Indian Highway Driving (2026 Baseline)
export const ICE_FUEL_ECONOMY_KM_PER_LITER = 14.0; // Typical 1.2L - 1.5L Indian Petrol Sedan / CUV
export const ICE_PETROL_PRICE_PER_LITER_INR = 104.5; // Average Indian highway fuel tariff
export const ICE_EMISSION_FACTOR_KG_CO2_PER_KM = 0.192; // Tailpipe + refining (2.69 kg CO2 / L)
export const EV_GRID_INTENSITY_KG_CO2_PER_KWH = 0.716; // Central Electricity Authority (CEA) Indian Grid Average
export const EV_BASE_CONSUMPTION_KWH_PER_KM = 0.145; // Typical Tata Curvv.ev / Nexon EV base consumption
export const EV_CHARGING_TARIFF_PER_KWH_INR = 14.5; // Blended 60kW DC Fast Charge + AC overnight rate
export const TREE_ANNUAL_ABSORPTION_KG_CO2 = 21.77; // EPA / IPCC mature tree absorption capacity per year

export class CarbonAnalyticsService {
  private inMemorySummaries = new Map<string, PostTripSummaryDto>();

  /**
   * Calculates ESG carbon abatement metrics comparing EV vs ICE baseline.
   */
  public calculateEsgBenchmark(
    distanceKm: number,
    energyUsedKwh: number,
    vehicleMode: 'EV' | 'PETROL' = 'EV',
    regenEnergyKwh: number = 0
  ): CarbonMetricsDto {
    const iceBaselineEmissionsKg = Number(
      (distanceKm * ICE_EMISSION_FACTOR_KG_CO2_PER_KM).toFixed(2)
    );

    let evGridEmissionsKg = 0;
    if (vehicleMode === 'PETROL') {
      evGridEmissionsKg = iceBaselineEmissionsKg;
    } else {
      // Net grid energy = total energy used minus regenerative braking captured
      const netGridKwh = Math.max(0, energyUsedKwh - regenEnergyKwh * 0.5);
      evGridEmissionsKg = Number((netGridKwh * EV_GRID_INTENSITY_KG_CO2_PER_KWH).toFixed(2));
    }

    const co2SavedKg = Number(
      Math.max(0, iceBaselineEmissionsKg - evGridEmissionsKg).toFixed(2)
    );

    const treesEquivalent = Number(
      (co2SavedKg / TREE_ANNUAL_ABSORPTION_KG_CO2).toFixed(2)
    );

    let carbonTierBadge: CarbonTierBadge = 'SAPLING';
    let carbonTierName = 'Sapling Scout';

    if (co2SavedKg >= 75) {
      carbonTierBadge = 'EARTH_GUARDIAN';
      carbonTierName = 'Earth Vanguard';
    } else if (co2SavedKg >= 35) {
      carbonTierBadge = 'FOREST';
      carbonTierName = 'Forest Champion';
    } else if (co2SavedKg >= 15) {
      carbonTierBadge = 'GROVE';
      carbonTierName = 'Grove Guardian';
    }

    return {
      iceBaselineEmissionsKg,
      evGridEmissionsKg,
      co2SavedKg,
      treesEquivalent,
      carbonTierBadge,
      carbonTierName,
    };
  }

  /**
   * Calculates financial savings comparing EV charging vs ICE petrol costs.
   */
  public calculateFinancialSavings(
    distanceKm: number,
    actualCostIncurredInr?: number,
    vehicleMode: 'EV' | 'PETROL' = 'EV',
    energyUsedKwh?: number
  ): FinancialSavingsDto {
    const fuelLitres = distanceKm / ICE_FUEL_ECONOMY_KM_PER_LITER;
    const iceCostBaselineInr = Math.round(fuelLitres * ICE_PETROL_PRICE_PER_LITER_INR);

    let actualCost = actualCostIncurredInr;
    if (actualCost === undefined) {
      if (vehicleMode === 'PETROL') {
        actualCost = iceCostBaselineInr;
      } else {
        const kwh = energyUsedKwh || distanceKm * EV_BASE_CONSUMPTION_KWH_PER_KM;
        actualCost = Math.round(kwh * EV_CHARGING_TARIFF_PER_KWH_INR);
      }
    }

    const netFinancialSavingsInr = Math.max(0, iceCostBaselineInr - actualCost);
    const percentageSaved =
      iceCostBaselineInr > 0
        ? Math.round((netFinancialSavingsInr / iceCostBaselineInr) * 100)
        : 0;

    return {
      iceCostBaselineInr,
      actualCostIncurredInr: actualCost,
      netFinancialSavingsInr,
      percentageSaved,
    };
  }

  /**
   * Calculates energy efficiency, regenerative braking recovery, and elevation dynamics.
   */
  public calculateEnergyMetrics(
    distanceKm: number,
    energyUsedKwh?: number,
    regenEnergyKwh?: number,
    elevationGainMeters?: number,
    elevationLossMeters?: number
  ): EnergyMetricsDto {
    const calculatedEnergyKwh = Number(
      (energyUsedKwh ?? distanceKm * EV_BASE_CONSUMPTION_KWH_PER_KM).toFixed(2)
    );

    // If down Khandala/Western Ghats, regen recovers ~18% of consumed energy
    const calculatedRegenKwh = Number(
      (regenEnergyKwh ?? (distanceKm > 30 ? calculatedEnergyKwh * 0.185 : 0)).toFixed(2)
    );

    const gainMeters = elevationGainMeters ?? 640; // Western Ghats Khandala pass ascent
    const lossMeters = elevationLossMeters ?? 580; // Pune plateau descent

    const efficiencyKwhPer100Km =
      distanceKm > 0
        ? Number(((calculatedEnergyKwh / distanceKm) * 100).toFixed(1))
        : 14.5;

    return {
      energyUsedKwh: calculatedEnergyKwh,
      regenEnergyKwh: calculatedRegenKwh,
      elevationGainMeters: gainMeters,
      elevationLossMeters: lossMeters,
      efficiencyKwhPer100Km,
    };
  }

  /**
   * Generates or retrieves the complete Post-Trip Summary DTO.
   */
  public async getPostTripSummary(
    tripId: string,
    params?: Partial<CompleteTripInput>
  ): Promise<PostTripSummaryDto> {
    // Check in-memory completed cache first
    const cached = this.inMemorySummaries.get(tripId);
    if (cached) return cached;

    let distanceKm = params?.distanceKm;
    let durationMinutes = params?.durationMinutes;
    let originName = params?.originName;
    let destinationName = params?.destinationName;
    let scenicStops = params?.scenicStops;

    // Check Redis for cached trip itinerary if parameters are missing
    if (!distanceKm || !originName || !destinationName) {
      try {
        const cachedItineraryStr = await redis.get(`trip_itinerary:${tripId}`);
        if (cachedItineraryStr) {
          const it = JSON.parse(cachedItineraryStr);
          distanceKm = distanceKm ?? it.totalDistanceKm;
          durationMinutes = durationMinutes ?? it.totalDurationMinutes;
          originName = originName ?? it.originName;
          destinationName = destinationName ?? it.destinationName;
          if (it.days && Array.isArray(it.days) && !scenicStops) {
            const stops = it.days
              .flatMap((d: any) => d.items.map((i: any) => i.title))
              .slice(0, 4);
            if (stops.length > 0) scenicStops = stops;
          }
        }
      } catch {}
    }

    const finalDistanceKm = distanceKm ?? 164;
    const finalDurationMinutes = durationMinutes ?? Math.round(finalDistanceKm * 1.15);
    const avgSpeedKmh = params?.avgSpeedKmh ?? 64;
    const vehicleMode = params?.vehicleMode ?? 'EV';
    const finalOriginName = originName ?? 'Origin';
    const finalDestinationName = destinationName ?? 'Destination';

    // 1. Energy Metrics
    const energyMetrics = this.calculateEnergyMetrics(
      finalDistanceKm,
      params?.energyUsedKwh,
      params?.regenEnergyKwh,
      params?.elevationGainMeters,
      params?.elevationLossMeters
    );

    // 2. Carbon / ESG Metrics
    const carbonMetrics = this.calculateEsgBenchmark(
      finalDistanceKm,
      energyMetrics.energyUsedKwh,
      vehicleMode,
      energyMetrics.regenEnergyKwh
    );

    // 3. Financial Savings
    const financialSavings = this.calculateFinancialSavings(
      finalDistanceKm,
      params?.actualCostIncurredInr,
      vehicleMode,
      energyMetrics.energyUsedKwh
    );

    // 4. Multi-Traveler Expense Settlement from ExpenseService
    const expenseData = expenseService.getSettlement(tripId);
    const expenseSettlement: ExpenseSettlementSummaryDto = {
      totalSpentInr: expenseData.totalSpent,
      perPersonShareInr:
        expenseData.travelerCount > 0
          ? Math.round((expenseData.totalSpent / expenseData.travelerCount) * 100) / 100
          : expenseData.totalSpent,
      currency: 'INR',
      settlementDebts: expenseData.settlementTransfers.map((t) => ({
        from: t.fromTravelerName,
        to: t.toTravelerName,
        amount: t.amount,
      })),
    };

    // 5. Journey Milestones & Verification Certificate
    const certHash = crypto
      .createHash('sha256')
      .update(`${tripId}-${finalDistanceKm}-${carbonMetrics.co2SavedKg}-${Date.now()}`)
      .digest('hex')
      .substring(0, 12)
      .toUpperCase();

    const dynamicScenicStops = scenicStops && scenicStops.length > 0
      ? scenicStops
      : [
          `${finalOriginName} Expressway Departure Gate`,
          `${finalOriginName} ➔ ${finalDestinationName} Midway Highway Hub`,
          `${finalDestinationName} Arrival Terminal`,
        ];

    const milestones: JourneyMilestonesDto = {
      stopsVisitedCount: params?.stopsVisitedCount ?? dynamicScenicStops.length,
      scenicStops: dynamicScenicStops,
      highestElevationReachedMeters: params?.elevationGainMeters ?? 550,
      completedAt: new Date().toISOString(),
      certificateId: `SAFAR-ESG-${certHash}`,
    };

    const summary: PostTripSummaryDto = {
      tripId,
      originName: finalOriginName,
      destinationName: finalDestinationName,
      distanceKm: finalDistanceKm,
      durationMinutes: finalDurationMinutes,
      avgSpeedKmh,
      vehicleMode,
      energyMetrics,
      carbonMetrics,
      financialSavings,
      expenseSettlement,
      milestones,
    };

    this.inMemorySummaries.set(tripId, summary);
    return summary;
  }

  /**
   * Finalizes a completed trip, updates database record if available, and returns summary.
   */
  public async completeTrip(
    userId: string | null,
    input: CompleteTripInput
  ): Promise<PostTripSummaryDto> {
    const summary = await this.getPostTripSummary(input.tripId, input);

    // If authenticated and database is available, persist or update Trip model
    if (userId) {
      try {
        const existingTrip = await prisma.trip.findUnique({
          where: { id: input.tripId },
        });

        if (existingTrip) {
          await prisma.trip.update({
            where: { id: input.tripId },
            data: {
              distanceKm: summary.distanceKm,
              durationMinutes: summary.durationMinutes,
              energyUsedKwh: summary.energyMetrics.energyUsedKwh,
              avgSpeedKmh: summary.avgSpeedKmh,
              costIncurred: summary.financialSavings.actualCostIncurredInr,
              iceCostBaseline: summary.financialSavings.iceCostBaselineInr,
              co2SavedKg: summary.carbonMetrics.co2SavedKg,
            },
          });
        }
      } catch (dbErr) {
        logger.warn({ dbErr, tripId: input.tripId }, 'Could not persist trip completion to database; using in-memory summary');
      }
    }

    this.inMemorySummaries.set(input.tripId, summary);
    logger.info({ tripId: input.tripId, co2SavedKg: summary.carbonMetrics.co2SavedKg }, 'Trip marked as completed with ESG carbon metrics');
    return summary;
  }
}

export const carbonAnalyticsService = new CarbonAnalyticsService();
