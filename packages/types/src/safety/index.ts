import { z } from 'zod';
import { latitudeQuerySchema, longitudeQuerySchema } from '../geo.js';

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

/**
 * The SEED record shape of a safe haven (`db/seed-safety.ts`). Its phone number, opening hours, CCTV,
 * women-desk and feature claims have no source: they are never served (R1-G4). Runtime output uses
 * `CorridorSafeHavenDtoSchema`.
 */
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

/** Origin of every runtime safety and place record: SafarAI demo seed data, never verified (R1-G4). */
export const DemoSeedOriginSchema = z.literal('DEMO_SEED');
export type DemoSeedOrigin = z.infer<typeof DemoSeedOriginSchema>;

/**
 * A safe haven as served (demo mode only). No phone number, opening hours, CCTV, women desk or features:
 * those seed claims are unsourced and would make a place appear safe or reachable (R1-G4). Strict.
 */
export const CorridorSafeHavenDtoSchema = SafeHavenStopSchema.omit({
  phone: true,
  isOpen24Hours: true,
  hasCctv: true,
  hasWomenDesk: true,
  features: true,
})
  .extend({ dataOrigin: DemoSeedOriginSchema })
  .strict();
export type CorridorSafeHavenDto = z.infer<typeof CorridorSafeHavenDtoSchema>;

/** The SEED record shape of a scam advisory. `verifiedReportsCount` has no report store behind it. */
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

/** A scam advisory as served (demo mode only): no verification count (R1-G4). Strict. */
export const CorridorScamAlertDtoSchema = ScamAlertSchema.omit({ verifiedReportsCount: true })
  .extend({ dataOrigin: DemoSeedOriginSchema })
  .strict();
export type CorridorScamAlertDto = z.infer<typeof CorridorScamAlertDtoSchema>;

export const EmergencyHelplineSchema = z.object({
  name: z.string(),
  number: z.string(),
  description: z.string(),
  iconType: z.enum(['POLICE', 'WOMEN', 'AMBULANCE', 'HIGHWAY']),
});
export type EmergencyHelplineDto = z.infer<typeof EmergencyHelplineSchema>;

/**
 * @deprecated Use `safetyAdvisoriesSchema` (canonical TripPlan contracts in `plan/`); removed once all
 * consumers migrate.
 *
 * R1-G4 (D1): the legacy corridor safety report, served only in explicit demo mode (production: 503
 * SAFETY_SOURCE_UNAVAILABLE). It carries no safety score, safety level, night-travel verdict, safety factors
 * or corridor name: those were computed from seed-record counts and coordinate boxes, not from any source.
 * An empty list means "no demo record", never "safe". `emergencyHelplines` are the national numbers
 * (authoritative, also served by GET /sos/helplines), not seed data.
 */
export const CorridorSafetyReportSchema = z
  .object({
    routeId: z.string().optional(),
    dataOrigin: DemoSeedOriginSchema,
    safeHavens: z.array(CorridorSafeHavenDtoSchema),
    scamAlerts: z.array(CorridorScamAlertDtoSchema),
    emergencyHelplines: z.array(EmergencyHelplineSchema),
  })
  .strict();
export type CorridorSafetyReportDto = z.infer<typeof CorridorSafetyReportSchema>;

export const CorridorSafetyQuerySchema = z.object({
  originLat: latitudeQuerySchema,
  originLng: longitudeQuerySchema,
  destLat: latitudeQuerySchema,
  destLng: longitudeQuerySchema,
  maxDetourKm: z.coerce.number().min(1).max(50).optional().default(20),
});
export type CorridorSafetyQuery = z.infer<typeof CorridorSafetyQuerySchema>;
