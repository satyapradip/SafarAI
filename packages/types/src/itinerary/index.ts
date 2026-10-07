import { z } from 'zod';
import { tripModeSchema } from '../trip/index.js';
import { TurnByTurnManeuverSchema } from '../copilot/index.js';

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
  estimatedCost: z.number().min(0).optional().default(0),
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

export const DayPlanSchema = z.object({
  dayNumber: z.number().int().min(1),
  date: z.string(), // YYYY-MM-DD
  theme: z.string(), // e.g. "Ghats Elevation Ascent & Highway Heritage Trail"
  summary: z.string(),
  distanceKm: z.number().min(0),
  estimatedDriveTimeMinutes: z.number().min(0),
  weatherSummary: z.object({
    condition: z.string(),
    avgTempC: z.number(),
    maxRainProbabilityPercent: z.number().min(0).max(100),
    rainWarning: z.boolean(),
  }),
  items: z.array(ItineraryItemSchema),
});
export type DayPlanDto = z.infer<typeof DayPlanSchema>;

export const TripItineraryResponseSchema = z.object({
  tripId: z.string().optional(),
  title: z.string(),
  mode: tripModeSchema,
  originName: z.string().optional(),
  destinationName: z.string().optional(),
  totalDays: z.number().int().min(1),
  totalDistanceKm: z.number().min(0),
  totalDurationMinutes: z.number().min(0).optional(),
  totalEstimatedCost: z.number().min(0),
  netEnergyKwh: z.number().optional(),
  co2SavedKg: z.number().optional(),
  startingSocPercent: z.number().min(0).max(100).optional(),
  safetyScore: z.number().min(0).max(100),
  weatherOverview: z.string(),
  days: z.array(DayPlanSchema),
  routeGeometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(z.tuple([z.number(), z.number()])),
  }),
  turnByTurnManeuvers: z.array(TurnByTurnManeuverSchema).optional(),
});
export type TripItineraryResponse = z.infer<typeof TripItineraryResponseSchema>;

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
  dietaryPreferences: z.array(z.string()).default(['LOCAL_FLAVORS']),
  interests: z.array(z.string()).default(['NATURE', 'FOOD']),
  batteryCapacityKwh: z.number().optional().default(40.5),
  startingSocPercent: z.number().optional().default(90),
  vehicleModel: z.string().optional().default('Tata Nexon EV Max'),
});
export type PlanItineraryRequest = z.infer<typeof PlanItineraryRequestSchema>;
export type PlanItineraryInput = z.input<typeof PlanItineraryRequestSchema>;

export const SwapItemRequestSchema = z.object({
  dayNumber: z.number().int().min(1),
  itemId: z.string(),
  preferredAlternativeType: z.enum(['INDOOR_CULTURE', 'DHABA', 'CAFE', 'SCENIC_REST']).default('INDOOR_CULTURE'),
});
export type SwapItemRequest = z.infer<typeof SwapItemRequestSchema>;
