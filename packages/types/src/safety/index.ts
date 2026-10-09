import { z } from 'zod';

/** @deprecated Use `safetyRiskLevelSchema` (ARCHITECTURE §15). Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const SafetyLevelSchema = z.enum(['EXCELLENT', 'SAFE', 'MODERATE', 'CAUTION']);
export type SafetyLevel = z.infer<typeof SafetyLevelSchema>;

export const SafeHavenTypeSchema = z.enum([
  'POLICE_CHECKPOST',
  'MONITORED_TOLL_PLAZA',
  'HIGHWAY_PATROL_STATION',
  'ALL_NIGHT_FOOD_MALL',
  'GOVT_REST_HOUSE',
]);
export type SafeHavenType = z.infer<typeof SafeHavenTypeSchema>;

export const ScamCategorySchema = z.enum([
  'PUNCTURE_EXTORTION',
  'FAKE_TOLL',
  'UNAUTHORIZED_ENTRY',
  'OVERPRICED_REPAIR',
  'TAXI_TOUT',
  'FAKE_FASTAG_BOOTH',
]);
export type ScamCategory = z.infer<typeof ScamCategorySchema>;

export const SafeHavenStopSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: SafeHavenTypeSchema,
  highway: z.string(),
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
    address: z.string(),
  }),
  phone: z.string(),
  isOpen24Hours: z.boolean(),
  hasCctv: z.boolean(),
  hasWomenDesk: z.boolean(),
  features: z.array(z.string()),
  detourDistanceKm: z.number().default(0),
});
export type SafeHavenStopDto = z.infer<typeof SafeHavenStopSchema>;

export const ScamAlertSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: ScamCategorySchema,
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  locationDescription: z.string(),
  highway: z.string(),
  approxCoordinates: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  tacticDescription: z.string(),
  howToAvoid: z.string(),
  verifiedReportsCount: z.number(),
});
export type ScamAlertDto = z.infer<typeof ScamAlertSchema>;

export const SafetyFactorScoreSchema = z.object({
  lightingScore: z.number().min(0).max(10),
  highwayPatrolScore: z.number().min(0).max(10),
  networkConnectivityScore: z.number().min(0).max(10),
  safeHavenDensityScore: z.number().min(0).max(10),
  avgEmergencyResponseMinutes: z.number(),
});
export type SafetyFactorScoreDto = z.infer<typeof SafetyFactorScoreSchema>;

export const EmergencyHelplineSchema = z.object({
  name: z.string(),
  number: z.string(),
  description: z.string(),
  iconType: z.enum(['POLICE', 'WOMEN', 'AMBULANCE', 'HIGHWAY']),
});
export type EmergencyHelplineDto = z.infer<typeof EmergencyHelplineSchema>;

/** @deprecated No numeric safety score (PAGES §7.5); use `safetyAdvisoriesSchema`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const CorridorSafetyReportSchema = z.object({
  routeId: z.string().optional(),
  corridorName: z.string(),
  overallSafetyScore: z.number().min(0).max(100),
  safetyLevel: SafetyLevelSchema,
  nightTravelSafe: z.boolean(),
  nightTravelAdvisory: z.string(),
  factors: SafetyFactorScoreSchema,
  safeHavens: z.array(SafeHavenStopSchema),
  scamAlerts: z.array(ScamAlertSchema),
  emergencyHelplines: z.array(EmergencyHelplineSchema),
});
export type CorridorSafetyReportDto = z.infer<typeof CorridorSafetyReportSchema>;

export const CorridorSafetyQuerySchema = z.object({
  originLat: z.coerce.number(),
  originLng: z.coerce.number(),
  destLat: z.coerce.number(),
  destLng: z.coerce.number(),
  maxDetourKm: z.coerce.number().min(1).max(50).optional().default(20),
});
export type CorridorSafetyQuery = z.infer<typeof CorridorSafetyQuerySchema>;
