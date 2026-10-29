import { z } from 'zod';
import { strictProvenanceSchema } from '../provenance/index.js';
import { strictWaypointSchema } from './status.js';

/**
 * Route truth (ARCHITECTURE §7, RULES §6, FR-05). SI units, matching the `routes` table.
 * A route never contains SOC, battery, elevation, charging, availability, weather or places.
 */

/** GeoJSON position: [longitude, latitude]. */
export const lngLatSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
export type LngLat = z.infer<typeof lngLatSchema>;

export const routeGeometrySchema = z
  .object({
    type: z.literal('LineString'),
    coordinates: z.array(lngLatSchema).min(2),
  })
  .strict();
export type RouteGeometry = z.infer<typeof routeGeometrySchema>;

/** [minLongitude, minLatitude, maxLongitude, maxLatitude]. */
export const routeBoundsSchema = z
  .tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ])
  .refine(([minLng, minLat, maxLng, maxLat]) => minLng <= maxLng && minLat <= maxLat, {
    message: 'bounds must be [minLng, minLat, maxLng, maxLat]',
  });

/** Maneuver vocabulary of routing providers. UNKNOWN when the provider did not say. */
export const RouteManeuverTypeEnum = {
  DEPART: 'DEPART',
  ARRIVE: 'ARRIVE',
  TURN: 'TURN',
  CONTINUE: 'CONTINUE',
  MERGE: 'MERGE',
  ON_RAMP: 'ON_RAMP',
  OFF_RAMP: 'OFF_RAMP',
  FORK: 'FORK',
  ROUNDABOUT: 'ROUNDABOUT',
  UTURN: 'UTURN',
  UNKNOWN: 'UNKNOWN',
} as const;
export type RouteManeuverType = (typeof RouteManeuverTypeEnum)[keyof typeof RouteManeuverTypeEnum];
export const routeManeuverTypeSchema = z.nativeEnum(RouteManeuverTypeEnum);

export const RouteManeuverModifierEnum = {
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  SLIGHT_LEFT: 'SLIGHT_LEFT',
  SLIGHT_RIGHT: 'SLIGHT_RIGHT',
  SHARP_LEFT: 'SHARP_LEFT',
  SHARP_RIGHT: 'SHARP_RIGHT',
  STRAIGHT: 'STRAIGHT',
  UTURN: 'UTURN',
} as const;
export type RouteManeuverModifier = (typeof RouteManeuverModifierEnum)[keyof typeof RouteManeuverModifierEnum];
export const routeManeuverModifierSchema = z.nativeEnum(RouteManeuverModifierEnum);

/** One navigation step. Missing provider text stays null; it is never replaced by a placeholder. */
export const routeStepSchema = z
  .object({
    distanceMeters: z.number().finite().nonnegative(),
    durationSeconds: z.number().finite().nonnegative(),
    location: lngLatSchema,
    maneuver: z
      .object({
        type: routeManeuverTypeSchema,
        modifier: routeManeuverModifierSchema.nullable(),
      })
      .strict(),
    instruction: z.string().min(1).nullable(),
    roadName: z.string().min(1).nullable(),
  })
  .strict();
export type RouteStep = z.infer<typeof routeStepSchema>;

export const routeLegSchema = z
  .object({
    distanceMeters: z.number().int().nonnegative(),
    durationSeconds: z.number().int().nonnegative(),
    steps: z.array(routeStepSchema),
  })
  .strict();
export type RouteLeg = z.infer<typeof routeLegSchema>;

/** Where this route was served from (ARCHITECTURE §7 order: cache, provider, persisted route). */
export const RouteServedFromEnum = {
  LIVE: 'LIVE',
  CACHE: 'CACHE',
  PERSISTED: 'PERSISTED',
} as const;
export type RouteServedFrom = (typeof RouteServedFromEnum)[keyof typeof RouteServedFromEnum];
export const routeServedFromSchema = z.nativeEnum(RouteServedFromEnum);

/** Route alternatives named in ARCHITECTURE §7 / FR-05. */
export const RouteProfileEnum = {
  FASTEST: 'FASTEST',
  BALANCED: 'BALANCED',
  CHARGER_SAFE: 'CHARGER_SAFE',
  SCENIC: 'SCENIC',
} as const;
export type RouteProfile = (typeof RouteProfileEnum)[keyof typeof RouteProfileEnum];
export const routeProfileSchema = z.nativeEnum(RouteProfileEnum);

/** Request for `POST /routes/calculate` (§22). No profile = provider default; nothing is assumed. */
export const routeRequestSchema = z
  .object({
    origin: strictWaypointSchema,
    destination: strictWaypointSchema,
    profile: routeProfileSchema.optional(),
  })
  .strict();
export type RouteRequest = z.infer<typeof routeRequestSchema>;

/**
 * A provider-produced route. Distance and duration are provider values; bounds must contain the
 * geometry; there is at least one leg.
 */
export const routeResultSchema = z
  .object({
    provider: z.string().min(1),
    providerRouteId: z.string().min(1).nullable(),
    servedFrom: routeServedFromSchema,
    profile: routeProfileSchema.nullable(),
    geometry: routeGeometrySchema,
    bounds: routeBoundsSchema,
    distanceMeters: z.number().int().nonnegative(),
    durationSeconds: z.number().int().nonnegative(),
    legs: z.array(routeLegSchema).min(1),
    provenance: strictProvenanceSchema,
  })
  .strict()
  .superRefine((route, ctx) => {
    const [minLng, minLat, maxLng, maxLat] = route.bounds;
    route.geometry.coordinates.forEach(([lng, lat], i) => {
      if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['geometry', 'coordinates', i],
          message: 'geometry point lies outside bounds',
        });
      }
    });
  });
export type RouteResult = z.infer<typeof routeResultSchema>;
