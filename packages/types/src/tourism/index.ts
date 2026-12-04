import { z } from 'zod';
import { latitudeQuerySchema, longitudeQuerySchema } from '../geo.js';

/** @deprecated Use `placeTypeSchema` (ARCHITECTURE §13). Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export const PlaceCategorySchema = z.enum([
  'DHABA',
  'RESTAURANT',
  'STAY',
  'VIEWPOINT',
  'REST_STOP',
]);
export type PlaceCategory = z.infer<typeof PlaceCategorySchema>;

export const DietaryOptionSchema = z.enum([
  'ALL',
  'PURE_VEG',
  'VEG_NON_VEG',
  'JAIN_FRIENDLY',
]);
export type DietaryOption = z.infer<typeof DietaryOptionSchema>;

export const AmenityTagSchema = z.enum([
  'CLEAN_WASHROOM',
  'EV_CHARGING',
  'FAMILY_FRIENDLY',
  'PARKING',
  'SCENIC_VIEW',
  'WI_FI',
  'OPEN_24_7',
  'CHAI_COFFEE',
]);
export type AmenityTag = z.infer<typeof AmenityTagSchema>;

/**
 * @deprecated Use `placeSchema` / `corridorPlaceSchema` (with provenance). Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate.
 *
 * The SEED record shape (`db/seed-places.ts`). Its charger fields (`hasEvCharger`, `evChargerDetails`,
 * the `EV_CHARGING` amenity) are unverified claims, not evidence of a usable charger (DEC-053): they are
 * never served at runtime. Runtime place output uses `CorridorPlaceDtoSchema`.
 */
export const HighwayPlaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: PlaceCategorySchema,
  highway: z.string(),
  corridor: z.string(),
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
    address: z.string(),
  }),
  rating: z.number().min(0).max(5),
  reviewCount: z.number(),
  cleanlinessScore: z.number().min(0).max(5),
  dietary: DietaryOptionSchema,
  hasEvCharger: z.boolean(),
  evChargerDetails: z.string().optional(),
  amenities: z.array(AmenityTagSchema),
  photoUrl: z.string().url(),
  specialtyDishes: z.array(z.string()).optional(),
  priceRange: z.enum(['BUDGET', 'MODERATE', 'PREMIUM']),
  avgDetourMinutes: z.number().default(0),
  detourDistanceKm: z.number().default(0),
  description: z.string(),
});
export type HighwayPlaceDto = z.infer<typeof HighwayPlaceSchema>;

/** Amenities a runtime place may carry: never `EV_CHARGING`, which a place record cannot verify (DEC-053). */
export const PlaceAmenityTagSchema = AmenityTagSchema.exclude(['EV_CHARGING']);
export type PlaceAmenityTag = z.infer<typeof PlaceAmenityTagSchema>;

/**
 * @deprecated Legacy runtime place output (`GET /places/corridor`, itinerary place data). Replaced by the
 * canonical `corridorPlaceSchema` / `CorridorPlace` in `plan/`, a different, provenance-carrying contract
 * (the `Dto` names keep the two apart; neither shape parses as the other).
 *
 * A seed place with every unverified charger claim removed (DEC-053): no `hasEvCharger`, no
 * `evChargerDetails`, no `EV_CHARGING` amenity (strict: such keys are rejected, not ignored), and
 * `description` is null (UNKNOWN) when the source record claims a charger, because its text repeats
 * the claim.
 */
export const CorridorPlaceDtoSchema = HighwayPlaceSchema.omit({
  hasEvCharger: true,
  evChargerDetails: true,
  amenities: true,
  description: true,
})
  .extend({
    amenities: z.array(PlaceAmenityTagSchema),
    description: z.string().nullable(),
    /**
     * R1-G4 (D1): every runtime place is a SafarAI demo seed record, served only in explicit demo mode.
     * Its rating, review count and cleanliness score are demo values, not verified real-world data.
     */
    dataOrigin: z.literal('DEMO_SEED'),
  })
  .strict();
export type CorridorPlaceDto = z.infer<typeof CorridorPlaceDtoSchema>;

export const CorridorPlacesQuerySchema = z.object({
  originLat: latitudeQuerySchema,
  originLng: longitudeQuerySchema,
  destLat: latitudeQuerySchema,
  destLng: longitudeQuerySchema,
  category: PlaceCategorySchema.optional(),
  dietary: DietaryOptionSchema.optional(),
  minRating: z.coerce.number().min(0).max(5).optional().default(3.8),
  /**
   * Removed (DEC-053): places carry no verified charger facts, so filtering by them is refused (400)
   * rather than silently ignored, which would broaden the results.
   */
  hasEvCharger: z
    .unknown()
    .refine((value) => value === undefined, {
      message: 'hasEvCharger is not supported: place records carry no verified EV charger facts',
    }).optional(),
  cleanWashroomOnly: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional(),
  maxDetourKm: z.coerce.number().min(1).max(50).optional().default(15),
});
export type CorridorPlacesQuery = z.infer<typeof CorridorPlacesQuerySchema>;
