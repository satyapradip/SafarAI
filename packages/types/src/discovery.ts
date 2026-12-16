import { z } from 'zod';
import { latitudeSchema, longitudeSchema } from './geo.js';
import { boundedRequestList, connectorTypeSchema } from './enums.js';

export const discoveryPointSchema = z.object({
  latitude: latitudeSchema,
  longitude: longitudeSchema,
});
export type DiscoveryPoint = z.infer<typeof discoveryPointSchema>;
export const discoveryRequestSchema = z
  .object({
    origin: discoveryPointSchema,
    destination: discoveryPointSchema.optional(),
    kind: z.enum(['chargers', 'tourist_attraction', 'restaurant', 'lodging', 'hospital']),
    connectors: boundedRequestList(z.array(connectorTypeSchema), 5).default([]),
    radiusKm: z.number().int().min(1).max(50).default(25),
  })
  .strict()
  .refine((r) => !r.destination || r.radiusKm <= 25)
  .refine((r) =>
    [r.origin, r.destination].every((p) => !p || p.latitude !== 0 || p.longitude !== 0)
  );
export type DiscoveryRequest = z.infer<typeof discoveryRequestSchema>;
export const reportStationSchema = discoveryPointSchema
  .extend({
    name: z
      .string()
      .trim()
      .min(3)
      .max(120)
      .regex(/^[^\p{Cc}\p{Cf}<>]+$/u),
    publicAccess: z.literal(true),
  })
  .strict()
  .refine((r) => r.latitude !== 0 || r.longitude !== 0);
export const placeInputSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .regex(/^[^\p{Cc}]+$/u),
  })
  .strict();
export const discoveryItemSchema = discoveryPointSchema.extend({
  name: z.string().trim().min(1).max(200),
  source: z.string().min(1).max(150),
  fetchedAt: z.string().datetime(),
  connectors: z.array(connectorTypeSchema),
  powerKw: z.number().positive().nullable(),
  distanceMeters: z.number().nonnegative(),
  alongMeters: z.number().nonnegative().nullable(),
  roadMeters: z.number().nonnegative().nullable(),
  roadMinutes: z.number().nonnegative().nullable(),
  status: z.enum(['UNKNOWN', 'AVAILABLE', 'OCCUPIED', 'OUT_OF_SERVICE']),
  observedAt: z.string().datetime().nullable(),
  snapshotDate: z.literal('2025-10-26').optional(),
  unverifiedPlug: z.literal(true).optional(),
  stationId: z.string().uuid().nullable(),
});
export type DiscoveryItem = z.infer<typeof discoveryItemSchema>;
export const discoveryResultSchema = z.object({
  items: z.array(discoveryItemSchema).max(50),
  // Separate, informational leads for filtered searches. Never a compatible stop.
  unverifiedPlugs: z.array(discoveryItemSchema.extend({
    unverifiedPlug: z.literal(true),
    connectors: z.array(connectorTypeSchema).length(0),
    snapshotDate: z.never().optional(),
    roadMeters: z.null(),
    roadMinutes: z.null(),
  })).max(10).optional(),
  failedSources: z.array(z.string()),
  sources: z.array(z.string()),
  limited: z.boolean(),
  placesEnabled: z.boolean(),
  largestGapKm: z.number().nonnegative().nullable(),
  radiusKm: z.number().positive(),
});
export type DiscoveryResult = z.infer<typeof discoveryResultSchema>;

export const ROUGH_ROAD_FACTOR = 1.25;
export const tripEstimateSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('preview'),
      origin: discoveryPointSchema,
      destination: discoveryPointSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('cost'),
      mode: z.enum(['EV', 'PETROL']),
      km: z.number().positive().max(100000),
      efficiency: z.string().max(32),
      price: z.string().max(32),
    })
    .strict(),
]);
