import { z } from 'zod';
import { boundedRequestList } from '../enums.js';
import { boundedQueryNumber } from '../geo.js';

/** Most scenic stops a completed trip can report (unchanged bound). */
const MAX_SCENIC_STOPS = 50;

export const CarbonTierBadgeEnum = {
  SAPLING: 'SAPLING',
  GROVE: 'GROVE',
  FOREST: 'FOREST',
  EARTH_GUARDIAN: 'EARTH_GUARDIAN',
} as const;

export type CarbonTierBadge = (typeof CarbonTierBadgeEnum)[keyof typeof CarbonTierBadgeEnum];
export const carbonTierBadgeSchema = z.nativeEnum(CarbonTierBadgeEnum);

// Bounds (R1-E) keep inputs inside plausible ranges and the database columns.
export const CompleteTripSchema = z.object({
  tripId: z.string().min(1).max(100),
  distanceKm: z.number().min(0).max(20_000),
  durationMinutes: z.number().int().min(1).max(100_000),
  energyUsedKwh: z.number().min(0).max(9_999.99).optional(),
  avgSpeedKmh: z.number().min(0).max(300).optional(),
  regenEnergyKwh: z.number().min(0).max(100_000).optional(),
  actualCostIncurredInr: z.number().min(0).max(999_999.99).optional(),
  vehicleMode: z.enum(['EV', 'PETROL']).optional().default('EV'),
  originName: z.string().max(200).optional(),
  destinationName: z.string().max(200).optional(),
  stopsVisitedCount: z.number().int().min(0).max(1000).optional(),
  scenicStops: boundedRequestList(z.array(z.string().max(200)).max(MAX_SCENIC_STOPS), MAX_SCENIC_STOPS).optional(),
  elevationGainMeters: z.number().min(0).max(100_000).optional(),
  elevationLossMeters: z.number().min(0).max(100_000).optional(),
}).refine((input) => input.avgSpeedKmh !== undefined || input.distanceKm / (input.durationMinutes / 60) <= 300, {
  message: 'Check the recorded distance and duration',
  path: ['durationMinutes'],
});

/**
 * Query of GET /trips/:tripId/summary. Numbers arrive as strings; an unparsable number is rejected
 * (never silently NaN).
 */
export const PostTripSummaryQuerySchema = z.object({
  distanceKm: boundedQueryNumber(0, 20_000).optional(),
  durationMinutes: boundedQueryNumber(1, 100_000).refine(Number.isInteger).optional(),
  energyUsedKwh: boundedQueryNumber(0, 100_000).optional(),
  vehicleMode: z.enum(['EV', 'PETROL']).optional(),
  originName: z.string().max(200).optional(),
  destName: z.string().max(200).optional(),
  destinationName: z.string().max(200).optional(),
});

export type CompleteTripInput = z.infer<typeof CompleteTripSchema>;

/**
 * Where a summary figure comes from (R1-G1). REPORTED: supplied for this trip by the caller (the trip's own
 * record). ESTIMATED: computed by SafarAI from a planning constant because no value was supplied; it is a
 * planning estimate, never a measurement.
 */
export type MetricSource = 'REPORTED' | 'ESTIMATED';

/** A figure computed from a fixed model (emission factors, fuel economy, tariffs), never measured. */
export type ModelledEstimate = 'MODELLED_ESTIMATE';

export interface EnergyMetricsDto {
  /** Energy used: as reported, or estimated from distance (see `energyUsedSource`). */
  energyUsedKwh: number;
  energyUsedSource: MetricSource;
  /** Regenerative recovery as reported; null (UNKNOWN) when not supplied. Never assumed. */
  regenEnergyKwh: number | null;
  /** Elevation gain / loss as reported; null (UNKNOWN) when not supplied. Never a default corridor. */
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  /** Only from reported energy over a non-zero distance; null otherwise (an estimate would echo the constant). */
  efficiencyKwhPer100Km: number | null;
}

export interface CarbonMetricsDto {
  /** Every carbon figure is a modelled estimate (fixed emission factors), never a measurement. */
  method: ModelledEstimate;
  /** The energy behind the EV figures: REPORTED or ESTIMATED; null for a PETROL trip (distance model only). */
  energyInputSource: MetricSource | null;
  iceBaselineEmissionsKg: number;
  evGridEmissionsKg: number;
  co2SavedKg: number;
  treesEquivalent: number;
  carbonTierBadge: CarbonTierBadge;
  carbonTierName: string;
}

export interface FinancialSavingsDto {
  /** Modelled from distance with fixed fuel economy and price. */
  iceCostBaselineMethod: ModelledEstimate;
  iceCostBaselineInr: number;
  /** REPORTED when the trip's cost was supplied; ESTIMATED when derived from (possibly estimated) energy. */
  actualCostSource: MetricSource;
  actualCostIncurredInr: number;
  netFinancialSavingsInr: number;
  percentageSaved: number;
}

export interface ExpenseSettlementSummaryDto {
  totalSpentInr: number;
  perPersonShareInr: number;
  currency: string;
  settlementDebts: Array<{
    from: string;
    to: string;
    amount: number;
  }>;
}

export interface JourneyMilestonesDto {
  stopsVisitedCount: number;
  scenicStops: string[];
  /** No elevation source exists: null (UNKNOWN). Never a fixed value. */
  highestElevationReachedMeters: number | null;
  completedAt: string;
  /** A reference for this summary. Not a certificate: nothing about the trip is verified. */
  summaryReference: string;
}

export interface PostTripSummaryDto {
  tripId: string;
  originName: string;
  destinationName: string;
  distanceKm: number;
  durationMinutes: number;
  avgSpeedKmh: number;
  vehicleMode: 'EV' | 'PETROL';
  energyMetrics: EnergyMetricsDto;
  carbonMetrics: CarbonMetricsDto;
  financialSavings: FinancialSavingsDto;
  expenseSettlement: ExpenseSettlementSummaryDto;
  milestones: JourneyMilestonesDto;
}
