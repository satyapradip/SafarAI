import { z } from 'zod';
import { boundedRequestList, tripStatusSchema, type TripStatus } from '../enums.js';

export const createTripSchema = z.object({
  requestId: z.string().uuid().optional(),
  vehicleId: z.string().uuid(),
  startLocationName: z.string().min(2),
  endLocationName: z.string().min(2),
  startLatitude: z.number().min(-90).max(90),
  startLongitude: z.number().min(-180).max(180),
  endLatitude: z.number().min(-90).max(90),
  endLongitude: z.number().min(-180).max(180),
  distanceKm: z.number().positive(),
  durationMinutes: z.number().int().positive(),
  energyUsedKwh: z.number().positive(),
  avgSpeedKmh: z.number().positive(),
  costIncurred: z.number().min(0),
  iceCostBaseline: z.number().min(0),
  co2SavedKg: z.number().min(0),
});

export type CreateTripRequest = z.infer<typeof createTripSchema>;

export const tripListQuerySchema = z.object({
  limit: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(100)).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().max(100_000)).optional(),
});

/**
 * Persisted Trip (Phase 1 canonical contract; Phase 8 / DEC-068). `status` follows the ARCHITECTURE §37 state
 * machine (see `canTransitionTripStatus`). One model holds both completed trip logs and planned/active journeys:
 * a metric is `null` when it is unknown (a trip that has not finished, or a figure nobody reported), never 0.
 * `vehicleId` is null when the plan used a typed vehicle rather than a saved one.
 */
const nullableMetric = z.number().min(0).nullable();
export const tripSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  vehicleId: z.string().uuid().nullable(),
  status: tripStatusSchema,
  startLocationName: z.string().min(1),
  endLocationName: z.string().min(1),
  startLatitude: z.number().min(-90).max(90),
  startLongitude: z.number().min(-180).max(180),
  endLatitude: z.number().min(-90).max(90),
  endLongitude: z.number().min(-180).max(180),
  distanceKm: nullableMetric,
  durationMinutes: z.number().int().min(0).nullable(),
  energyUsedKwh: nullableMetric,
  avgSpeedKmh: nullableMetric,
  costIncurred: nullableMetric,
  iceCostBaseline: nullableMetric,
  co2SavedKg: nullableMetric,
  createdAt: z.string().datetime(),
});
export type Trip = z.infer<typeof tripSchema>;

/** A trip as `GET /trips` returns it. Unknown figures are `null` (DEC-068); consumers must not show them as 0. */
export interface TripDto {
  id: string;
  userId: string;
  /** Null when the trip used a typed (unsaved) vehicle. */
  vehicleId: string | null;
  /** Saved vehicle make/model, or the typed vehicle label; absent when unknown. */
  vehicleModel?: string;
  status: TripStatus;
  startLocationName: string;
  endLocationName: string;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  distanceKm: number | null;
  durationMinutes: number | null;
  energyUsedKwh: number | null;
  avgSpeedKmh: number | null;
  costIncurred: number | null;
  iceCostBaseline: number | null;
  /** Null unless both the ICE baseline and the cost are known. */
  netFinancialSavings: number | null;
  co2SavedKg: number | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}

export interface TripAnalyticsResponse {
  summary: {
    totalDistanceKm: number;
    totalTripsCount: number;
    totalEnergyUsedKwh: number;
    totalCostIncurred: number;
    totalIceCostBaseline: number;
    totalFinancialSavings: number;
    totalCo2SavedKg: number;
    treesPlantedEquivalent: number;
    averageEfficiencyWhKm: number;
    averageCostPerKm: number;
  };
  timeSeries: {
    date: string;
    distanceKm: number;
    energyUsedKwh: number;
    costIncurred: number;
    co2SavedKg: number;
  }[];
}

// ==========================================
// Phase 2: Dual-Mode Trip Intent Wizard Types
// ==========================================

export const TripModeEnum = {
  EV: 'EV',
  PETROL: 'PETROL',
} as const;
export type TripMode = (typeof TripModeEnum)[keyof typeof TripModeEnum];
export const tripModeSchema = z.nativeEnum(TripModeEnum);

export const GroupTypeEnum = {
  SOLO: 'SOLO',
  COUPLE: 'COUPLE',
  FAMILY: 'FAMILY',
  FRIENDS: 'FRIENDS',
} as const;
export type GroupType = (typeof GroupTypeEnum)[keyof typeof GroupTypeEnum];
export const groupTypeSchema = z.nativeEnum(GroupTypeEnum);

export const BudgetTierEnum = {
  BUDGET: 'BUDGET',
  BALANCED: 'BALANCED',
  LUXURY: 'LUXURY',
} as const;
export type BudgetTier = (typeof BudgetTierEnum)[keyof typeof BudgetTierEnum];
export const budgetTierSchema = z.nativeEnum(BudgetTierEnum);

export const DietaryPreferenceEnum = {
  ANY: 'ANY',
  PURE_VEG: 'PURE_VEG',
  LOCAL_FLAVORS: 'LOCAL_FLAVORS',
  JAIN: 'JAIN',
  HALAL: 'HALAL',
  VEGAN: 'VEGAN',
} as const;
export type DietaryPreference = (typeof DietaryPreferenceEnum)[keyof typeof DietaryPreferenceEnum];
export const dietaryPreferenceSchema = z.nativeEnum(DietaryPreferenceEnum);

export const TripInterestEnum = {
  HERITAGE: 'HERITAGE',
  NATURE: 'NATURE',
  FOOD: 'FOOD',
  BEACHES: 'BEACHES',
  ADVENTURE: 'ADVENTURE',
  SPIRITUAL: 'SPIRITUAL',
} as const;
export type TripInterest = (typeof TripInterestEnum)[keyof typeof TripInterestEnum];
export const tripInterestSchema = z.nativeEnum(TripInterestEnum);

export const waypointSchema = z.object({
  name: z.string().min(2, 'Location name must be at least 2 characters'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type Waypoint = z.infer<typeof waypointSchema>;

export const evParamsSchema = z.object({
  // Vehicle facts have no defaults: a missing value is a validation error, never a stand-in vehicle.
  vehicleModel: z.string(),
  savedVehicleId: z.string().uuid().optional(),
  batteryCapacityKwh: z.number().positive(),
  startingSocPercent: z.number().min(5).max(100),
  targetArrivalSocPercent: z.number().min(10).max(50).default(15),
  acComfortLevel: z.enum(['ECO', 'NORMAL', 'MAX']).default('NORMAL'),
});
export type EvParams = z.infer<typeof evParamsSchema>;

export const tripJournalSchema = z.object({ note: z.string().trim().max(4000).nullable() }).strict();
export type TripJournalDto = z.infer<typeof tripJournalSchema>;

export const touristParamsSchema = z.object({
  vehicleFuelType: z.enum(['PETROL', 'DIESEL', 'HYBRID']).default('PETROL'),
  fuelMileageKmpl: z.number().positive().default(16.5),
  travelPace: z.enum(['RELAXED', 'BALANCED', 'FAST_PACED']).default('BALANCED'),
  scenicCorridorPreference: z
    .enum(['COASTAL', 'MOUNTAIN_GHATS', 'EXPRESSWAY_DIRECT'])
    .default('COASTAL'),
});
export type TouristParams = z.infer<typeof touristParamsSchema>;

/** Whether a string is a real calendar date in YYYY-MM-DD form (no "2026-02-31", no free text). */
export function isIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export const isoCalendarDateSchema = z.string().refine(isIsoCalendarDate, 'Valid start date required (YYYY-MM-DD)');

/** A departure time on the traveler's local clock, 24-hour "HH:mm". */
export const departureTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Valid departure time required (HH:mm)');

export const tripIntentSchema = z.object({
  mode: tripModeSchema.default('EV'),
  origin: waypointSchema,
  destination: waypointSchema,
  startDate: isoCalendarDateSchema,
  /** Absent = not stated; the itinerary then reports a labelled planning assumption. */
  departureTime: departureTimeSchema.optional(),
  durationDays: z.number().int().min(1).max(7).default(2),
  groupType: groupTypeSchema.default('COUPLE'),
  travelerCount: z.number().int().min(1).max(15).default(2),
  budgetTier: budgetTierSchema.default('BALANCED'),
  dietaryPreferences: boundedRequestList(z.array(dietaryPreferenceSchema)).default(['LOCAL_FLAVORS']),
  interests: boundedRequestList(z.array(tripInterestSchema)).default(['NATURE', 'FOOD']),
  evParams: evParamsSchema.optional(),
  touristParams: touristParamsSchema.optional(),
});
export type TripIntentRequest = z.infer<typeof tripIntentSchema>;

export interface TripIntentResponse {
  sessionId: string;
  intent: TripIntentRequest;
  /** @deprecated Crow-flies estimate, not a route fact. Route distance comes from `RouteResult`. */
  distanceKmEstimated: number;
  estimatedDriveTimeMinutes: number;
  modeHeadline: string;
  recommendedStopsCount: number;
  createdAt: string;
}

