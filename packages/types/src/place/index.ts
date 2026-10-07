import { z } from 'zod';
import { provenanceSchema } from '../provenance/index.js';

export const geoPointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof geoPointSchema>;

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
