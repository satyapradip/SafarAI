import { z } from 'zod';
import { factSchema, strictProvenanceSchema } from '../provenance/index.js';
import { placeSchema, placeTypeSchema } from '../place/index.js';
import { weatherSnapshotSchema } from '../weather/index.js';
import { strictGeoPointSchema } from './status.js';

/**
 * Corridor context sections of the TripPlan: places (§13), weather (§14) and safety (§15).
 * All entries are provider facts with provenance. An empty list from a source that answered means
 * "nothing reported", never "safe" or "clear".
 */

// ---------- Places ----------

/**
 * A place as embedded in the TripPlan. `category` is the canonical place type: the single source
 * of truth for what the place is (a provider category that does not map to a PlaceType is not a
 * corridor place). Strict: unknown keys are rejected.
 */
export const corridorPlaceDetailsSchema = placeSchema
  .extend({
    category: placeTypeSchema,
    location: strictGeoPointSchema,
    provenance: strictProvenanceSchema,
  })
  .strict();

export const corridorPlaceSchema = z
  .object({
    place: corridorPlaceDetailsSchema,
    routeDistanceMeters: z.number().finite().nonnegative(),
    detourDistanceMeters: z.number().finite().nonnegative().nullable(),
    /** Source rating on a 0..5 scale, when the source reports one. */
    rating: factSchema(z.number().min(0).max(5)),
  })
  .strict();
export type CorridorPlace = z.infer<typeof corridorPlaceSchema>;

export const corridorPlacesSchema = z
  .object({ places: z.array(corridorPlaceSchema) })
  .strict()
  .refine((c) => new Set(c.places.map((p) => p.place.id)).size === c.places.length, {
    message: 'duplicate place in corridor places',
  });
export type CorridorPlaces = z.infer<typeof corridorPlacesSchema>;

// ---------- Weather ----------

/** A forecast as embedded in the TripPlan (strict; unknown keys rejected). */
export const corridorForecastSchema = weatherSnapshotSchema.extend({ provenance: strictProvenanceSchema }).strict();

/** A forecast point along the route. `id` is the stable reference used by itinerary items. */
export const corridorWeatherCheckpointSchema = z
  .object({
    id: z.string().min(1),
    routeDistanceMeters: z.number().finite().nonnegative(),
    forecast: corridorForecastSchema,
  })
  .strict();
export type CorridorWeatherCheckpoint = z.infer<typeof corridorWeatherCheckpointSchema>;

/**
 * Corridor forecast. At least one real checkpoint; points without a forecast are counted, not
 * invented. With no checkpoint at all the weather section is UNAVAILABLE instead.
 */
export const corridorWeatherSchema = z
  .object({
    checkpoints: z.array(corridorWeatherCheckpointSchema).min(1),
    unavailableCheckpointCount: z.number().int().nonnegative(),
  })
  .strict()
  .refine((w) => new Set(w.checkpoints.map((c) => c.id)).size === w.checkpoints.length, {
    message: 'duplicate weather checkpoint id',
    path: ['checkpoints'],
  });
export type CorridorWeather = z.infer<typeof corridorWeatherSchema>;

// ---------- Safety ----------

/** ARCHITECTURE §15. Advisory, never an absolute guarantee. */
export const SafetyRiskLevelEnum = {
  LOWER_RISK: 'LOWER_RISK',
  MODERATE: 'MODERATE',
  ELEVATED: 'ELEVATED',
  UNKNOWN: 'UNKNOWN',
} as const;
export type SafetyRiskLevel = (typeof SafetyRiskLevelEnum)[keyof typeof SafetyRiskLevelEnum];
export const safetyRiskLevelSchema = z.nativeEnum(SafetyRiskLevelEnum);

/**
 * One safety advisory. Source, observation time, confidence and expiry live in `provenance`
 * (single place, no duplicated timestamps); an advisory must carry an observation time.
 */
export const safetyAdvisorySchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().min(1),
    severity: safetyRiskLevelSchema,
    location: strictGeoPointSchema.nullable(),
    routeDistanceMeters: z.number().finite().nonnegative().nullable(),
    provenance: strictProvenanceSchema,
  })
  .strict()
  .refine((a) => a.provenance.observedAt != null, {
    message: 'a safety advisory requires provenance.observedAt',
    path: ['provenance', 'observedAt'],
  });
export type SafetyAdvisory = z.infer<typeof safetyAdvisorySchema>;

/** No aggregate "safe" level or numeric score (PAGES §7.5): only sourced advisories. */
export const safetyAdvisoriesSchema = z
  .object({ advisories: z.array(safetyAdvisorySchema) })
  .strict()
  .refine((s) => new Set(s.advisories.map((a) => a.id)).size === s.advisories.length, {
    message: 'duplicate advisory id',
  });
export type SafetyAdvisories = z.infer<typeof safetyAdvisoriesSchema>;
