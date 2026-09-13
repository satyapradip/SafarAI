import { z } from 'zod';

export const CarbonTierBadgeEnum = {
  SAPLING: 'SAPLING',
  GROVE: 'GROVE',
  FOREST: 'FOREST',
  EARTH_GUARDIAN: 'EARTH_GUARDIAN',
} as const;

export type CarbonTierBadge = (typeof CarbonTierBadgeEnum)[keyof typeof CarbonTierBadgeEnum];
export const carbonTierBadgeSchema = z.nativeEnum(CarbonTierBadgeEnum);

export const CompleteTripSchema = z.object({
  tripId: z.string().min(1),
  distanceKm: z.number().min(0),
  durationMinutes: z.number().min(1),
  energyUsedKwh: z.number().min(0).optional(),
  avgSpeedKmh: z.number().min(0).optional(),
  regenEnergyKwh: z.number().min(0).optional(),
  actualCostIncurredInr: z.number().min(0).optional(),
  vehicleMode: z.enum(['EV', 'PETROL']).optional().default('EV'),
  originName: z.string().optional(),
  destinationName: z.string().optional(),
  stopsVisitedCount: z.number().min(0).optional(),
  scenicStops: z.array(z.string()).optional(),
  elevationGainMeters: z.number().optional(),
  elevationLossMeters: z.number().optional(),
});

export type CompleteTripInput = z.infer<typeof CompleteTripSchema>;

export interface EnergyMetricsDto {
  energyUsedKwh: number;
  regenEnergyKwh: number;
  elevationGainMeters: number;
  elevationLossMeters: number;
  efficiencyKwhPer100Km: number;
}

export interface CarbonMetricsDto {
  iceBaselineEmissionsKg: number;
  evGridEmissionsKg: number;
  co2SavedKg: number;
  treesEquivalent: number;
  carbonTierBadge: CarbonTierBadge;
  carbonTierName: string;
}

export interface FinancialSavingsDto {
  iceCostBaselineInr: number;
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
  highestElevationReachedMeters: number;
  completedAt: string;
  certificateId: string;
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
