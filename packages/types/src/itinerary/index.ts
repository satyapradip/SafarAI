import { z } from 'zod';
import { boundedRequestList } from '../enums.js';
import { tripModeSchema } from '../trip/index.js';
import { energyAssessmentSchema, plannedVehicleInputsSchema } from '../route/index.js';
import { chargingSectionSchema, planningPolicySchema } from '../plan/trip-plan.js';
import { supportedConnectorsSchema } from '../plan/charging.js';
import { itineraryGeneratorSchema } from '../plan/itinerary.js';
import { TurnByTurnManeuverSchema } from '../copilot/index.js';
import { itineraryChargingNoticeSchema } from './charging-notice.js';

export * from './charging-notice.js';
export * from './charging-display.js';

export const ItineraryItemTypeEnum = {
  DEPARTURE: 'DEPARTURE',
  DRIVE: 'DRIVE',
  CHARGING_STOP: 'CHARGING_STOP',
  FOOD_STOP: 'FOOD_STOP',
  ATTRACTION: 'ATTRACTION',
  WEATHER_SWAP: 'WEATHER_SWAP',
  HOTEL_CHECKIN: 'HOTEL_CHECKIN',
  REST_STOP: 'REST_STOP',
} as const;

export type ItineraryItemType = (typeof ItineraryItemTypeEnum)[keyof typeof ItineraryItemTypeEnum];
export const itineraryItemTypeSchema = z.nativeEnum(ItineraryItemTypeEnum);

/** @deprecated Use `tripPlanItineraryItemSchema` (reference-based). Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const ItineraryItemSchema = z.object({
  id: z.string(),
  timeSlot: z.string(), // e.g. "08:00 AM - 09:30 AM"
  type: itineraryItemTypeSchema,
  title: z.string(),
  description: z.string(),
  locationName: z.string(),
  coordinates: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  durationMinutes: z.number().min(5),
  /**
   * null = UNKNOWN cost (e.g. a charging stop without a known tariff). An omitted cost is UNKNOWN too:
   * it parses to null, never to 0 as a stand-in. 0 means a known zero cost.
   */
  estimatedCost: z.number().min(0).nullable().default(null),
  socExpectedPercent: z.number().min(0).max(100).optional(),
  chargingPowerKw: z.number().optional(),
  weather: z
    .object({
      tempC: z.number(),
      condition: z.string(),
      rainProbabilityPercent: z.number().min(0).max(100),
      isAdverse: z.boolean().default(false),
    })
    .optional(),
  isSwapped: z.boolean().optional(),
  swapDetails: z
    .object({
      originalTitle: z.string(),
      reason: z.string(),
      indoorAlternative: z.string(),
    })
    .optional(),
  scamAdvisory: z.string().optional(),
  amenities: z.array(z.string()).optional(),
  photoUrl: z.string().url().optional(),
});
export type ItineraryItemDto = z.infer<typeof ItineraryItemSchema>;

/** @deprecated Use `tripPlanItineraryDaySchema`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const DayPlanSchema = z.object({
  dayNumber: z.number().int().min(1),
  date: z.string(), // YYYY-MM-DD
  theme: z.string(), // e.g. "Ghats Elevation Ascent & Highway Heritage Trail"
  summary: z.string(),
  distanceKm: z.number().min(0),
  estimatedDriveTimeMinutes: z.number().min(0),
  // Omitted when weather data is unavailable (UNKNOWN). Never filled with placeholder weather.
  weatherSummary: z
    .object({
      condition: z.string(),
      avgTempC: z.number(),
      maxRainProbabilityPercent: z.number().min(0).max(100),
      rainWarning: z.boolean(),
    })
    .optional(),
  items: z.array(ItineraryItemSchema),
});
export type DayPlanDto = z.infer<typeof DayPlanSchema>;

/** @deprecated Use `tripPlanSchema`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const TripItineraryResponseSchema = z.object({
  tripId: z.string().optional(),
  title: z.string(),
  mode: tripModeSchema,
  /** The requested origin and destination names (DEC-055); never written by AI output. */
  originName: z.string().min(1),
  destinationName: z.string().min(1),
  totalDays: z.number().int().min(1),
  totalDistanceKm: z.number().min(0),
  /** The provider route's duration (DEC-048); never written by AI output. */
  totalDurationMinutes: z.number().min(0),
  /** The requested starting SOC of an EV trip; absent for non-EV trips. Never written by AI output. */
  startingSocPercent: z.number().min(0).max(100).optional(),
  /** Live HUD maneuvers, only from the provider route's own steps (DEC-048); possibly empty. */
  turnByTurnManeuvers: z.array(TurnByTurnManeuverSchema),
  /** Sum of the known item costs only: items with an UNKNOWN (null) cost are not included. */
  totalEstimatedCost: z.number().min(0),
  netEnergyKwh: z.number().optional(),
  co2SavedKg: z.number().optional(),
  /**
   * R1-G4 (D1): no safety source exists, so there is no corridor safety score: always null (UNKNOWN). The
   * previous number was computed from seed-record counts.
   */
  safetyScore: z.number().min(0).max(100).nullable(),
  /**
   * Present ('DEMO_SEED') only when corridor places or advisories in this itinerary come from SafarAI demo
   * seed data (explicit demo mode). Absent: no seed data was used.
   */
  corridorDataOrigin: z.literal('DEMO_SEED').optional(),
  /** EV trips only: where every vehicle input of the energy estimate came from (R1-G5). */
  vehicleInputs: plannedVehicleInputsSchema.optional(),
  weatherOverview: z.string(),
  days: z.array(DayPlanSchema),
  routeGeometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(z.tuple([z.number(), z.number()])),
  }),
  /**
   * Confidence of the EV energy estimate behind this itinerary (DEC-048); null for non-EV trips.
   * Set by the deterministic planner, never by AI output.
   */
  energyAssessment: energyAssessmentSchema.nullable(),
  /**
   * The canonical charging result (DEC-051), set by the deterministic planner, never by AI output.
   * NOT_APPLICABLE (NON_EV_MODE) for non-EV trips.
   */
  charging: chargingSectionSchema,
  /** The resolved planning policy behind the energy and charging results (DEC-051); null for non-EV trips. */
  planningPolicy: planningPolicySchema.nullable(),
  /**
   * The charging notice (DEC-055): a projection of `charging` and `energyAssessment` and whether the
   * energy inputs were confirmed. Set by the backend, never by AI output.
   */
  chargingNotice: itineraryChargingNoticeSchema,
  /**
   * Which generator wrote the itinerary (DEC-055): the deterministic planner, or AI with the provider,
   * the model actually requested and the prompt version. Set by the backend, never by AI output.
   */
  generatedBy: itineraryGeneratorSchema,
});
export type TripItineraryResponse = z.infer<typeof TripItineraryResponseSchema>;

/** @deprecated Use `tripPlanRequestSchema`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const PlanItineraryRequestSchema = z.object({
  intentSessionId: z.string().optional(),
  origin: z.object({
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
  }),
  destination: z.object({
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
  }),
  mode: tripModeSchema.default('EV'),
  startDate: z.string().default(() => new Date().toISOString().split('T')[0]),
  durationDays: z.number().int().min(1).max(7).default(2),
  travelerCount: z.number().int().min(1).max(15).default(2),
  budgetTier: z.enum(['BUDGET', 'BALANCED', 'LUXURY']).default('BALANCED'),
  dietaryPreferences: boundedRequestList(z.array(z.string())).default(['LOCAL_FLAVORS']),
  interests: boundedRequestList(z.array(z.string())).default(['NATURE', 'FOOD']),
  // Vehicle facts have no defaults: unknown stays unknown. EV planning requires the first two.
  // A supplied value must be physically valid; it is rejected, never clamped.
  batteryCapacityKwh: z.number().finite().positive().optional(),
  /**
   * Connector types the vehicle supports, as stated by the caller (DEC-052). Absent = connector
   * compatibility UNKNOWN; nothing is assumed from a vehicle model or a preferred connector.
   */
  supportedConnectors: supportedConnectorsSchema.optional(),
  startingSocPercent: z.number().finite().min(0).max(100).optional(),
  vehicleModel: z.string().optional(),
});
export type PlanItineraryRequest = z.infer<typeof PlanItineraryRequestSchema>;
export type PlanItineraryInput = z.input<typeof PlanItineraryRequestSchema>;

/** @deprecated Weather alternatives are `weatherAlternative` on itinerary items. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const SwapItemRequestSchema = z.object({
  dayNumber: z.number().int().min(1),
  itemId: z.string(),
  preferredAlternativeType: z.enum(['INDOOR_CULTURE', 'DHABA', 'CAFE', 'SCENIC_REST']).default('INDOOR_CULTURE'),
});
export type SwapItemRequest = z.infer<typeof SwapItemRequestSchema>;
