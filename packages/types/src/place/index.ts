import { z } from 'zod';
import { provenanceSchema } from '../provenance/index.js';

export const geoPointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof geoPointSchema>;

/**
 * Canonical place categories (ARCHITECTURE §13, PHASES Phase 7). Replaces the legacy tourism
 * `PlaceCategorySchema`. `placeSchema.category` stays a string to match the database column.
 */
export const PlaceTypeEnum = {
  ATTRACTION: 'ATTRACTION',
  RESTAURANT: 'RESTAURANT',
  DHABA: 'DHABA',
  CAFE: 'CAFE',
  VIEWPOINT: 'VIEWPOINT',
  HOTEL: 'HOTEL',
  REST_STOP: 'REST_STOP',
  FUEL: 'FUEL',
  HOSPITAL: 'HOSPITAL',
  POLICE: 'POLICE',
  TOILET: 'TOILET',
} as const;
export type PlaceType = (typeof PlaceTypeEnum)[keyof typeof PlaceTypeEnum];
export const placeTypeSchema = z.nativeEnum(PlaceTypeEnum);

export const placeSchema = z.object({
  id: z.string().uuid(),
  provider: z.string().min(1),
  providerPlaceId: z.string().min(1),
  name: z.string().min(1).max(200),
  category: z.string().min(1).max(50),
  address: z.string().nullable().optional(),
  location: geoPointSchema,
  provenance: provenanceSchema,
});
export type Place = z.infer<typeof placeSchema>;
