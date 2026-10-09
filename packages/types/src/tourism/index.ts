import { z } from 'zod';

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

/** @deprecated Use `placeSchema` / `corridorPlaceSchema` (with provenance). Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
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

export const CorridorPlacesQuerySchema = z.object({
  originLat: z.coerce.number(),
  originLng: z.coerce.number(),
  destLat: z.coerce.number(),
  destLng: z.coerce.number(),
  category: PlaceCategorySchema.optional(),
  dietary: DietaryOptionSchema.optional(),
  minRating: z.coerce.number().min(0).max(5).optional().default(3.8),
  hasEvCharger: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional(),
  cleanWashroomOnly: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional(),
  maxDetourKm: z.coerce.number().min(1).max(50).optional().default(15),
});
export type CorridorPlacesQuery = z.infer<typeof CorridorPlacesQuerySchema>;
