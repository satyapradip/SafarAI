import { z } from 'zod';
import { geoPointSchema } from '../place/index.js';
import { waypointSchema } from '../trip/index.js';

/**
 * Shared primitives for the canonical TripPlan: section names, issue codes, section states and
 * sourced input values.
 *
 * Two status axes exist and must not be mixed:
 * - Fact quality (ARCHITECTURE §27): FRESH | STALE | EXPIRED | UNKNOWN | CONFLICTING | UNAVAILABLE,
 *   carried by `factSchema` on individual external facts.
 * - Section/computation state (RULES §6.3 route states, extended): REQUESTED | CALCULATING | READY |
 *   STALE | FAILED | UNAVAILABLE | NOT_APPLICABLE. The persisted TripPlan holds terminal states only
 *   (`planSection`); REQUESTED / CALCULATING exist only in the progress contract (`planSectionProgress`).
 */

export const PlanSectionNameEnum = {
  ROUTE: 'ROUTE',
  ENERGY: 'ENERGY',
  CHARGING: 'CHARGING',
  PLACES: 'PLACES',
  WEATHER: 'WEATHER',
  SAFETY: 'SAFETY',
  ITINERARY: 'ITINERARY',
} as const;
export type PlanSectionName = (typeof PlanSectionNameEnum)[keyof typeof PlanSectionNameEnum];
export const planSectionNameSchema = z.nativeEnum(PlanSectionNameEnum);

/** Stable machine-readable codes (RULES §17). */
export const PlanIssueCodeEnum = {
  ROUTE_PROVIDER_UNAVAILABLE: 'ROUTE_PROVIDER_UNAVAILABLE',
  NO_ROUTE_FOUND: 'NO_ROUTE_FOUND',
  INVALID_PROVIDER_RESPONSE: 'INVALID_PROVIDER_RESPONSE',
  VEHICLE_FACTS_MISSING: 'VEHICLE_FACTS_MISSING',
  ENGINE_ERROR: 'ENGINE_ERROR',
  CHARGER_DATA_UNAVAILABLE: 'CHARGER_DATA_UNAVAILABLE',
  PLACES_PROVIDER_UNAVAILABLE: 'PLACES_PROVIDER_UNAVAILABLE',
  WEATHER_PROVIDER_UNAVAILABLE: 'WEATHER_PROVIDER_UNAVAILABLE',
  SAFETY_SOURCE_UNAVAILABLE: 'SAFETY_SOURCE_UNAVAILABLE',
  AI_UNAVAILABLE: 'AI_UNAVAILABLE',
  AI_VALIDATION_FAILED: 'AI_VALIDATION_FAILED',
  PROVIDER_NOT_CONFIGURED: 'PROVIDER_NOT_CONFIGURED',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  NON_EV_MODE: 'NON_EV_MODE',
  COMPATIBILITY_UNKNOWN: 'COMPATIBILITY_UNKNOWN',
  DATA_STALE: 'DATA_STALE',
} as const;
export type PlanIssueCode = (typeof PlanIssueCodeEnum)[keyof typeof PlanIssueCodeEnum];
export const planIssueCodeSchema = z.nativeEnum(PlanIssueCodeEnum);

/**
 * Codes a FAILED section may carry: an attempt was made and errored, or definitively found nothing.
 * Provider-down codes appear in both sets: FAILED = this attempt errored; UNAVAILABLE = the source
 * was known to be down, so no attempt was made.
 */
export const PLAN_FAILURE_CODES = [
  'ROUTE_PROVIDER_UNAVAILABLE',
  'NO_ROUTE_FOUND',
  'INVALID_PROVIDER_RESPONSE',
  'ENGINE_ERROR',
  'CHARGER_DATA_UNAVAILABLE',
  'PLACES_PROVIDER_UNAVAILABLE',
  'WEATHER_PROVIDER_UNAVAILABLE',
  'SAFETY_SOURCE_UNAVAILABLE',
  'AI_UNAVAILABLE',
  'AI_VALIDATION_FAILED',
] as const satisfies readonly PlanIssueCode[];

/** Codes an UNAVAILABLE section may carry: nothing could be attempted. */
export const PLAN_UNAVAILABLE_CODES = [
  'PROVIDER_NOT_CONFIGURED',
  'DEPENDENCY_UNAVAILABLE',
  'VEHICLE_FACTS_MISSING',
  'ROUTE_PROVIDER_UNAVAILABLE',
  'CHARGER_DATA_UNAVAILABLE',
  'PLACES_PROVIDER_UNAVAILABLE',
  'WEATHER_PROVIDER_UNAVAILABLE',
  'SAFETY_SOURCE_UNAVAILABLE',
  'AI_UNAVAILABLE',
] as const satisfies readonly PlanIssueCode[];

/** Issue codes that are meaningful for each section (FAILED or UNAVAILABLE). */
export const PLAN_SECTION_ISSUE_CODES: Readonly<Record<PlanSectionName, readonly PlanIssueCode[]>> = {
  ROUTE: ['ROUTE_PROVIDER_UNAVAILABLE', 'NO_ROUTE_FOUND', 'INVALID_PROVIDER_RESPONSE', 'PROVIDER_NOT_CONFIGURED'],
  ENERGY: ['VEHICLE_FACTS_MISSING', 'ENGINE_ERROR', 'DEPENDENCY_UNAVAILABLE'],
  CHARGING: [
    'CHARGER_DATA_UNAVAILABLE',
    'INVALID_PROVIDER_RESPONSE',
    'PROVIDER_NOT_CONFIGURED',
    'ENGINE_ERROR',
    'DEPENDENCY_UNAVAILABLE',
  ],
  PLACES: ['PLACES_PROVIDER_UNAVAILABLE', 'INVALID_PROVIDER_RESPONSE', 'PROVIDER_NOT_CONFIGURED', 'DEPENDENCY_UNAVAILABLE'],
  WEATHER: ['WEATHER_PROVIDER_UNAVAILABLE', 'INVALID_PROVIDER_RESPONSE', 'PROVIDER_NOT_CONFIGURED', 'DEPENDENCY_UNAVAILABLE'],
  SAFETY: ['SAFETY_SOURCE_UNAVAILABLE', 'INVALID_PROVIDER_RESPONSE', 'PROVIDER_NOT_CONFIGURED', 'DEPENDENCY_UNAVAILABLE'],
  ITINERARY: ['AI_UNAVAILABLE', 'AI_VALIDATION_FAILED', 'ENGINE_ERROR', 'PROVIDER_NOT_CONFIGURED', 'DEPENDENCY_UNAVAILABLE'],
};

/** Sections each section may depend on (the targets allowed for DEPENDENCY_UNAVAILABLE). */
export const PLAN_SECTION_DEPENDENCIES: Readonly<Record<PlanSectionName, readonly PlanSectionName[]>> = {
  ROUTE: [],
  ENERGY: ['ROUTE'],
  CHARGING: ['ROUTE', 'ENERGY'],
  PLACES: ['ROUTE'],
  WEATHER: ['ROUTE'],
  SAFETY: ['ROUTE'],
  ITINERARY: ['ROUTE', 'ENERGY', 'CHARGING', 'PLACES', 'WEATHER', 'SAFETY'],
};

/** A computation or provider attempt errored. Retrying may help. */
export const planFailureSchema = z
  .object({
    code: z.enum(PLAN_FAILURE_CODES),
    message: z.string().min(1),
    retryable: z.boolean(),
  })
  .strict();
export type PlanFailure = z.infer<typeof planFailureSchema>;

/**
 * No result can be produced: no source is configured, the source is down, required inputs are
 * missing, or a section this one depends on has no data. `dependsOn` is required exactly when the
 * code is DEPENDENCY_UNAVAILABLE.
 */
export const planUnavailableSchema = z
  .object({
    code: z.enum(PLAN_UNAVAILABLE_CODES),
    message: z.string().min(1).nullable(),
    dependsOn: planSectionNameSchema.nullable(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const isDependency = r.code === PlanIssueCodeEnum.DEPENDENCY_UNAVAILABLE;
    if (isDependency !== (r.dependsOn !== null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dependsOn'],
        message: 'dependsOn is required for, and only for, DEPENDENCY_UNAVAILABLE',
      });
    }
  });
export type PlanUnavailable = z.infer<typeof planUnavailableSchema>;

export const PlanSectionStatusEnum = {
  REQUESTED: 'REQUESTED',
  CALCULATING: 'CALCULATING',
  READY: 'READY',
  STALE: 'STALE',
  FAILED: 'FAILED',
  UNAVAILABLE: 'UNAVAILABLE',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
} as const;
export type PlanSectionStatus = (typeof PlanSectionStatusEnum)[keyof typeof PlanSectionStatusEnum];
export const planSectionStatusSchema = z.nativeEnum(PlanSectionStatusEnum);

/** Section states that carry data. Every other state carries none. */
export const DATA_BEARING_SECTION_STATUSES: readonly PlanSectionStatus[] = ['READY', 'STALE'];
/** Orchestration states: work has not finished. Never part of a persisted TripPlan. */
export const PENDING_SECTION_STATUSES: readonly PlanSectionStatus[] = ['REQUESTED', 'CALCULATING'];

const tuple = <T extends unknown[]>(...items: T) => items;

const terminalSectionVariants = <T extends z.ZodTypeAny>(dataSchema: T) =>
  tuple(
    z
      .object({ status: z.literal(PlanSectionStatusEnum.READY), data: dataSchema, completedAt: z.string().datetime() })
      .strict(),
    z
      .object({ status: z.literal(PlanSectionStatusEnum.STALE), data: dataSchema, completedAt: z.string().datetime() })
      .strict(),
    z.object({ status: z.literal(PlanSectionStatusEnum.FAILED), error: planFailureSchema }).strict(),
    z.object({ status: z.literal(PlanSectionStatusEnum.UNAVAILABLE), reason: planUnavailableSchema }).strict(),
    z
      .object({
        status: z.literal(PlanSectionStatusEnum.NOT_APPLICABLE),
        reason: z.object({ code: z.literal(PlanIssueCodeEnum.NON_EV_MODE) }).strict(),
      })
      .strict(),
  );

/**
 * A persisted TripPlan section: a strict discriminated union of terminal outcomes on `status`:
 * - READY / STALE: `data` and `completedAt` are required.
 * - FAILED: `error` is required (failure codes only).
 * - UNAVAILABLE: `reason` is required (unavailable codes only).
 * - NOT_APPLICABLE: only NON_EV_MODE (for EV-only sections).
 * Variants are strict, so e.g. a FAILED section cannot also carry data.
 */
export const planSection = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.discriminatedUnion('status', terminalSectionVariants(dataSchema));

/** A section while a plan is being computed: terminal outcomes plus REQUESTED / CALCULATING. */
export const planSectionProgress = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal(PlanSectionStatusEnum.REQUESTED) }).strict(),
    z.object({ status: z.literal(PlanSectionStatusEnum.CALCULATING) }).strict(),
    ...terminalSectionVariants(dataSchema),
  ]);

/** Where a planning input value came from (PAGES §6.3: user-entered, stored or live). */
export const InputSourceEnum = {
  USER_ENTERED: 'USER_ENTERED',
  VEHICLE_PROFILE: 'VEHICLE_PROFILE',
  LIVE_TELEMETRY: 'LIVE_TELEMETRY',
  WEATHER_FORECAST: 'WEATHER_FORECAST',
} as const;
export type InputSource = (typeof InputSourceEnum)[keyof typeof InputSourceEnum];
export const inputSourceSchema = z.nativeEnum(InputSourceEnum);

/** An input value together with where it came from. */
export const sourcedValue = <T extends z.ZodTypeAny, S extends [InputSource, ...InputSource[]]>(
  valueSchema: T,
  allowedSources: S,
) => z.object({ value: valueSchema, source: z.enum(allowedSources) }).strict();

/** Strict variants of shared shapes for embedding in canonical contracts (unknown keys rejected). */
export const strictGeoPointSchema = geoPointSchema.strict();
export const strictWaypointSchema = waypointSchema.strict();
