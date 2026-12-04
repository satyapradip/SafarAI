import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import {
  PostTripSummaryDto,
  CompleteTripInput,
  CarbonTierBadge,
  EnergyMetricsDto,
  CarbonMetricsDto,
  FinancialSavingsDto,
  ExpenseSettlementSummaryDto,
  JourneyMilestonesDto,
  MetricSource,
  TripExpenseSummaryDto,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { expenseService } from './expense.service.js';
import { AppError, logger, NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { getOwnedTrip } from './trip-access.service.js';

// Physical and Economic Constants for Indian Highway Driving (2026 Baseline)
export const ICE_FUEL_ECONOMY_KM_PER_LITER = 14.0; // Typical 1.2L - 1.5L Indian Petrol Sedan / CUV
export const ICE_PETROL_PRICE_PER_LITER_INR = 104.5; // Average Indian highway fuel tariff
export const ICE_EMISSION_FACTOR_KG_CO2_PER_KM = 0.192; // Tailpipe + refining (2.69 kg CO2 / L)
export const EV_GRID_INTENSITY_KG_CO2_PER_KWH = 0.716; // Central Electricity Authority (CEA) Indian Grid Average
export const EV_BASE_CONSUMPTION_KWH_PER_KM = 0.145; // Typical Tata Curvv.ev / Nexon EV base consumption
export const EV_CHARGING_TARIFF_PER_KWH_INR = 14.5; // Blended 60kW DC Fast Charge + AC overnight rate
export const TREE_ANNUAL_ABSORPTION_KG_CO2 = 21.77; // EPA / IPCC mature tree absorption capacity per year

/** Whether `POST /trips/:id/complete` may write metrics for this trip (DEC-068). */
export function isPostTripMetricsWritable(trip: { status: string; sourceIntentId?: string | null }): boolean {
  if (trip.status === 'COMPLETED') return true;
  // Trip logs written before 0002 carry the column default DRAFT; they were never part of a lifecycle.
  return trip.status === 'DRAFT' && !trip.sourceIntentId;
}

export class CarbonAnalyticsService {
  /**
   * Calculates ESG carbon abatement metrics comparing EV vs ICE baseline. Every figure is a modelled
   * estimate (fixed emission factors). `energyInputSource` states whether the EV energy behind it was
   * reported or itself estimated (R1-G1). Unknown regeneration (null) is no recovery: nothing is assumed.
   */
  public calculateEsgBenchmark(
    distanceKm: number,
    energyUsedKwh: number,
    vehicleMode: 'EV' | 'PETROL' = 'EV',
    regenEnergyKwh: number | null = null,
    energyInputSource: MetricSource = 'REPORTED'
  ): CarbonMetricsDto {
    const iceBaselineEmissionsKg = Number(
      (distanceKm * ICE_EMISSION_FACTOR_KG_CO2_PER_KM).toFixed(2)
    );

    let evGridEmissionsKg = 0;
    if (vehicleMode === 'PETROL') {
      evGridEmissionsKg = iceBaselineEmissionsKg;
    } else {
      // Net grid energy = total energy used minus regenerative braking captured
      const netGridKwh = Math.max(0, energyUsedKwh - (regenEnergyKwh ?? 0) * 0.5);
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
      method: 'MODELLED_ESTIMATE',
      energyInputSource: vehicleMode === 'PETROL' ? null : energyInputSource,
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
        const kwh = energyUsedKwh ?? distanceKm * EV_BASE_CONSUMPTION_KWH_PER_KM;
        actualCost = Math.round(kwh * EV_CHARGING_TARIFF_PER_KWH_INR);
      }
    }

    const netFinancialSavingsInr = Math.max(0, iceCostBaselineInr - actualCost);
    const percentageSaved =
      iceCostBaselineInr > 0
        ? Math.round((netFinancialSavingsInr / iceCostBaselineInr) * 100)
        : 0;

    return {
      iceCostBaselineMethod: 'MODELLED_ESTIMATE',
      iceCostBaselineInr,
      // Supplied for this trip, or derived (PETROL: the ICE model; EV: energy x tariff, possibly estimated).
      actualCostSource: actualCostIncurredInr === undefined ? 'ESTIMATED' : 'REPORTED',
      actualCostIncurredInr: actualCost,
      netFinancialSavingsInr,
      percentageSaved,
    };
  }

  /**
   * Energy figures for a trip (R1-G1). Energy used is the reported value, or a planning estimate from
   * distance (flagged ESTIMATED). Regeneration and elevation are only ever the reported values: without
   * them they are null (UNKNOWN), never a default corridor (previously 640 m / 580 m and 18.5 % regen).
   * Efficiency needs reported energy and a non-zero distance; otherwise it is null.
   */
  public calculateEnergyMetrics(
    distanceKm: number,
    energyUsedKwh?: number,
    regenEnergyKwh?: number,
    elevationGainMeters?: number,
    elevationLossMeters?: number
  ): EnergyMetricsDto {
    const energyUsedSource: MetricSource = energyUsedKwh === undefined ? 'ESTIMATED' : 'REPORTED';
    const calculatedEnergyKwh = Number(
      (energyUsedKwh ?? distanceKm * EV_BASE_CONSUMPTION_KWH_PER_KM).toFixed(2)
    );

    const efficiencyKwhPer100Km =
      energyUsedSource === 'REPORTED' && distanceKm > 0
        ? Number(((calculatedEnergyKwh / distanceKm) * 100).toFixed(1))
        : null;

    return {
      energyUsedKwh: calculatedEnergyKwh,
      energyUsedSource,
      regenEnergyKwh: regenEnergyKwh === undefined ? null : Number(regenEnergyKwh.toFixed(2)),
      elevationGainMeters: elevationGainMeters ?? null,
      elevationLossMeters: elevationLossMeters ?? null,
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
    return this.buildPostTripSummary(tripId, params, expenseService.getSettlement(tripId));
  }

  private buildPostTripSummary(
    tripId: string,
    params?: Partial<CompleteTripInput>,
    expenseData: TripExpenseSummaryDto = expenseService.calculateSettlement(tripId, []),
    completedAt = new Date()
  ): PostTripSummaryDto {
    // R1-E: a summary needs the trip's real distance and duration. Without them there is no summary (404);
    // a default corridor (previously Mumbai -> Pune, 164 km, 185 min) is never substituted.
    if (params?.distanceKm === undefined || params?.durationMinutes === undefined) {
      throw new NotFoundError('Trip summary');
    }
    const distanceKm = params.distanceKm;
    const durationMinutes = params.durationMinutes;
    // Derived from the supplied distance and duration when not given; never a fixed default speed.
    const avgSpeedKmh = params.avgSpeedKmh ?? Number((distanceKm / (durationMinutes / 60)).toFixed(1));
    const vehicleMode = params.vehicleMode ?? 'EV';
    // Unknown place names stay empty; no default place is named.
    const originName = params.originName ?? '';
    const destinationName = params.destinationName ?? '';

    // 1. Energy Metrics
    const energyMetrics = this.calculateEnergyMetrics(
      distanceKm,
      params?.energyUsedKwh,
      params?.regenEnergyKwh,
      params?.elevationGainMeters,
      params?.elevationLossMeters
    );

    // 2. Carbon / ESG Metrics
    const carbonMetrics = this.calculateEsgBenchmark(
      distanceKm,
      energyMetrics.energyUsedKwh,
      vehicleMode,
      energyMetrics.regenEnergyKwh,
      energyMetrics.energyUsedSource
    );

    // 3. Financial Savings
    const financialSavings = this.calculateFinancialSavings(
      distanceKm,
      params?.actualCostIncurredInr,
      vehicleMode,
      energyMetrics.energyUsedKwh
    );

    // 4. Multi-Traveler Expense Settlement from ExpenseService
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

    // 5. Journey Milestones and a summary reference (R1-G1: not a certificate; nothing is verified)
    const referenceHash = crypto
      .createHash('sha256')
      .update(`${tripId}-${distanceKm}-${carbonMetrics.co2SavedKg}-${completedAt.toISOString()}`)
      .digest('hex')
      .substring(0, 12)
      .toUpperCase();

    const milestones: JourneyMilestonesDto = {
      // R1-E: only recorded stops; none are invented (previously 3 named Mumbai-Pune stops).
      stopsVisitedCount: params?.stopsVisitedCount ?? params?.scenicStops?.length ?? 0,
      scenicStops: params?.scenicStops ?? [],
      // No elevation source exists, so the highest point reached is UNKNOWN (previously always 640 m).
      highestElevationReachedMeters: null,
      completedAt: completedAt.toISOString(),
      summaryReference: `SAFAR-SUM-${referenceHash}`,
    };

    const summary: PostTripSummaryDto = {
      tripId,
      originName,
      destinationName,
      distanceKm,
      durationMinutes,
      avgSpeedKmh,
      vehicleMode,
      energyMetrics,
      carbonMetrics,
      financialSavings,
      expenseSettlement,
      milestones,
    };

    return summary;
  }

  /**
   * The post-trip summary of a stored trip owned by `userId` (R1-B). Another user's trip answers 404
   * before any measurements or expenses are read.
   */
  public async getOwnedPostTripSummary(
    userId: string,
    tripId: string,
    params?: Partial<CompleteTripInput>
  ): Promise<PostTripSummaryDto> {
    const trip = await getOwnedTrip(tripId, userId);
    const vehicleMode = params?.vehicleMode ?? (trip.completionVehicleMode === 'EV' || trip.completionVehicleMode === 'PETROL'
      ? trip.completionVehicleMode : undefined);
    const isPreview = params?.distanceKm !== undefined && params.durationMinutes !== undefined;
    if (!isPreview && (!isPostTripMetricsWritable(trip) || !vehicleMode || trip.distanceKm == null || !trip.durationMinutes)) {
      throw new NotFoundError('Trip summary');
    }
    const expenses = await expenseService.getSavedExpenses(trip.id, userId);
    return this.buildPostTripSummary(trip.id, {
      ...params,
      distanceKm: params?.distanceKm ?? Number(trip.distanceKm),
      durationMinutes: params?.durationMinutes ?? trip.durationMinutes ?? undefined,
      energyUsedKwh: params?.energyUsedKwh ?? (trip.energyUsedKwh == null ? undefined : Number(trip.energyUsedKwh)),
      actualCostIncurredInr: trip.costIncurred == null ? undefined : Number(trip.costIncurred),
      vehicleMode,
      originName: params?.originName ?? trip.startLocationName,
      destinationName: params?.destinationName ?? trip.endLocationName,
    }, expenseService.calculateSettlement(trip.id, expenses), trip.endedAt ?? trip.updatedAt);
  }

  /**
   * Finalizes a stored trip owned by `userId` and returns its summary (R1-B). Another user's trip answers
   * 404 and nothing is computed, cached or written. A failed write is an error, never a reported success.
   */
  public async completeTrip(userId: string, input: CompleteTripInput): Promise<PostTripSummaryDto> {
    const trip = await getOwnedTrip(input.tripId, userId);
    // DEC-068: this endpoint records post-trip metrics only. It never ends a trip: a planned, active, paused or
    // cancelled trip is refused before anything is computed or written; ending goes through /transition.
    // COMPLETED trips and legacy logs created before the lifecycle (status DRAFT, no plan link) are accepted.
    if (!isPostTripMetricsWritable(trip)) {
      throw new AppError(
        'TRIP_NOT_COMPLETED',
        409,
        'Only a finished trip can record post-trip metrics. End the trip first (POST /trips/:id/transition).',
        { status: trip.status }
      );
    }
    // The response is computed locally and only published after the durable updates commit.
    const expenses = await expenseService.getSavedExpenses(trip.id, userId);
    const summary = this.buildPostTripSummary(trip.id, {
      ...input,
      originName: input.originName ?? trip.startLocationName,
      destinationName: input.destinationName ?? trip.endLocationName,
    }, expenseService.calculateSettlement(trip.id, expenses), trip.endedAt ?? trip.updatedAt);

    // R1-G1: the stored trip keeps only figures backed by this completion's reported inputs. An estimate
    // (energy from distance, cost from estimated energy, carbon from estimated energy) never overwrites
    // a stored value as if it were measured; those columns are left unchanged.
    const energyReported = summary.energyMetrics.energyUsedSource === 'REPORTED';
    const carbonBasisReported = summary.carbonMetrics.energyInputSource !== 'ESTIMATED';
    try {
      await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM trips WHERE id = ${trip.id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
        `;
        if (locked.length === 0) throw new NotFoundError('Trip');
        const current = await tx.trip.findFirst({ where: { id: trip.id, userId } });
        if (!current) throw new NotFoundError('Trip');
        if (!isPostTripMetricsWritable(current)) throw new AppError('TRIP_NOT_COMPLETED', 409, 'Only a finished trip can record post-trip metrics.');

        const distance = new Prisma.Decimal(summary.distanceKm).toDecimalPlaces(2);
        const contribution = current.sourceIntentId && current.vehicleId ? distance : null;
        if (contribution && current.vehicleId) {
          const delta = contribution.minus(current.odometerDistanceKm ?? 0);
          if (!delta.isZero()) {
            const updated = await tx.vehicle.updateMany({ where: { id: current.vehicleId, userId },
              data: { odometerKm: { increment: delta } } });
            if (updated.count !== 1) throw new NotFoundError('Vehicle');
          }
        }

        await tx.trip.update({
          where: { id: trip.id, userId },
          data: {
            distanceKm: distance,
            ...(contribution ? { odometerDistanceKm: contribution } : {}),
            durationMinutes: summary.durationMinutes,
            avgSpeedKmh: summary.avgSpeedKmh,
            completionVehicleMode: input.vehicleMode,
            ...(energyReported ? { energyUsedKwh: summary.energyMetrics.energyUsedKwh } : {}),
            ...(summary.financialSavings.actualCostSource === 'REPORTED'
              ? { costIncurred: summary.financialSavings.actualCostIncurredInr }
              : {}),
            ...(carbonBasisReported
              ? { iceCostBaseline: summary.financialSavings.iceCostBaselineInr, co2SavedKg: summary.carbonMetrics.co2SavedKg }
              : {}),
          },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new ServiceUnavailableError('TRIPS_UNAVAILABLE', 'Trip data is temporarily unavailable');
    }

    logger.info({ tripId: input.tripId, co2SavedKg: summary.carbonMetrics.co2SavedKg }, 'Trip marked as completed with ESG carbon metrics');
    return summary;
  }
}

export const carbonAnalyticsService = new CarbonAnalyticsService();
