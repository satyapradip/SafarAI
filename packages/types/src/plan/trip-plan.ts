import { z } from 'zod';
import { boundedRequestList } from '../enums.js';
import { budgetTierSchema, dietaryPreferenceSchema, tripInterestSchema, tripModeSchema } from '../trip/index.js';
import { PlaceTypeEnum } from '../place/index.js';
import {
  InputSourceEnum,
  PLAN_SECTION_DEPENDENCIES,
  PLAN_SECTION_ISSUE_CODES,
  type PlanIssueCode,
  type PlanSectionName,
  type PlanSectionStatus,
  planIssueCodeSchema,
  planSection,
  planSectionNameSchema,
  planSectionProgress,
  sourcedValue,
  strictWaypointSchema,
} from './status.js';
import { routeProfileSchema, routeResultSchema } from './route-result.js';
import { energyResultSchema } from './energy.js';
import {
  ChargingOutcomeEnum,
  chargingPlanSchema,
  sameConnectorCompatibility,
  supportedConnectorsSchema,
  vehicleConnectorCompatibilitySchema,
} from './charging.js';
import { corridorPlacesSchema, corridorWeatherSchema, safetyAdvisoriesSchema } from './context.js';
import { tripPlanItinerarySchema } from './itinerary.js';

/**
 * Canonical TripPlan (ARCHITECTURE §6, §16, §17; PAGES §5.7/§5.8). Each domain section is
 * independently truthful and carries its own state. Request shapes carry no defaults for trip or
 * vehicle facts.
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'invalid calendar date');

const percent = z.number().min(0).max(100);

// ---------- Policy thresholds ----------

/**
 * Baseline planning defaults: the example defaults of ARCHITECTURE §8. They are configurable
 * policy (RULES §7: configuration, not universal truths); deployments may configure other values
 * through `PlanningPolicyDefaults`. Comfort settings (HVAC, cabin temperature) have no default.
 */
export const ARCHITECTURE_POLICY_DEFAULTS = {
  minimumArrivalSocPercent: 15,
  targetArrivalSocPercent: 20,
  chargingTargetSocPercent: 70,
} as const;

const THRESHOLD_KEYS = ['minimumArrivalSocPercent', 'targetArrivalSocPercent', 'chargingTargetSocPercent'] as const;
type ThresholdKey = (typeof THRESHOLD_KEYS)[number];

/** Relationships every resolved policy must satisfy, whatever the source of each value. */
const THRESHOLD_RULES: readonly { lower: ThresholdKey; upper: ThresholdKey; strict: boolean; message: string }[] = [
  {
    lower: 'minimumArrivalSocPercent',
    upper: 'targetArrivalSocPercent',
    strict: false,
    message: 'target arrival SOC must not be below the minimum arrival SOC',
  },
  {
    lower: 'minimumArrivalSocPercent',
    upper: 'chargingTargetSocPercent',
    strict: true,
    message: 'charging target SOC must exceed the minimum arrival SOC',
  },
];

const violates = (rule: (typeof THRESHOLD_RULES)[number], values: Partial<Record<ThresholdKey, number>>) => {
  const lower = values[rule.lower];
  const upper = values[rule.upper];
  if (lower === undefined || upper === undefined) return false;
  return rule.strict ? upper <= lower : upper < lower;
};

/** System defaults for omitted thresholds (deployment configuration). Must be self-consistent. */
export const planningPolicyDefaultsSchema = z
  .object({
    minimumArrivalSocPercent: percent,
    targetArrivalSocPercent: percent,
    chargingTargetSocPercent: percent,
  })
  .strict()
  .superRefine((d, ctx) => {
    for (const rule of THRESHOLD_RULES) {
      if (violates(rule, d)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [rule.upper], message: rule.message });
    }
  });
export type PlanningPolicyDefaults = z.infer<typeof planningPolicyDefaultsSchema>;

// ---------- Request ----------

export const tripPlanIntentSchema = z
  .object({
    mode: tripModeSchema,
    origin: strictWaypointSchema,
    destination: strictWaypointSchema,
    startDate: isoDate,
    durationDays: z.number().int().min(1).max(7),
    travelerCount: z.number().int().min(1).max(15),
    /** Absent preference = no preference. Nothing is defaulted. */
    preferences: z
      .object({
        routeProfile: routeProfileSchema.optional(),
        budgetTier: budgetTierSchema.optional(),
        dietary: boundedRequestList(z.array(dietaryPreferenceSchema)).optional(),
        interests: boundedRequestList(z.array(tripInterestSchema)).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type TripPlanIntent = z.infer<typeof tripPlanIntentSchema>;

/** EV vehicle information. Either a garage vehicle or manually entered facts; never assumed. */
export const tripPlanEvRequestSchema = z.discriminatedUnion('vehicleSource', [
  z
    .object({
      vehicleSource: z.literal('GARAGE'),
      vehicleId: z.string().uuid(),
      /** When absent, the stored vehicle SOC is used and labelled VEHICLE_PROFILE with its age. */
      startingSocPercent: percent.optional(),
    })
    .strict(),
  z
    .object({
      vehicleSource: z.literal('MANUAL'),
      label: z.string().min(1).optional(),
      batteryCapacityKwh: z.number().positive(),
      /** Absent = usable capacity UNKNOWN: energy is UNAVAILABLE, never estimated from battery capacity. */
      usableCapacityKwh: z.number().positive().optional(),
      baseConsumptionKwhPerKm: z.number().positive(),
      /** Absent = vehicle connector compatibility UNKNOWN. */
      supportedConnectors: supportedConnectorsSchema.optional(),
      startingSocPercent: percent,
    })
    .strict(),
]);
export type TripPlanEvRequest = z.infer<typeof tripPlanEvRequestSchema>;

/** Invalid configured policy defaults: a deployment configuration error, raised when building a schema. */
export class PlanningPolicyDefaultsError extends Error {
  constructor(readonly issues: { path: (string | number)[]; message: string }[]) {
    super(`invalid planning policy defaults: ${issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    this.name = 'PlanningPolicyDefaultsError';
  }
}

const configuredDefaults = (defaults: unknown): PlanningPolicyDefaults => {
  const parsed = planningPolicyDefaultsSchema.safeParse(defaults);
  if (!parsed.success) {
    throw new PlanningPolicyDefaultsError(parsed.error.issues.map(normalizeIssue));
  }
  return parsed.data;
};

function normalizeIssue({ path, message }: { path: PropertyKey[]; message: string }) {
  return { path: path.map((key) => typeof key === 'symbol' ? String(key) : key), message };
}

/** Planning policy fields as requested. Every field optional; omitted thresholds take the configured system defaults. */
const planningPolicyRequestFields = z
  .object({
    minimumArrivalSocPercent: percent.optional(),
    targetArrivalSocPercent: percent.optional(),
    chargingTargetSocPercent: percent.optional(),
    targetCabinTempC: z.number().min(16).max(30).optional(),
    hvacActive: z.boolean().optional(),
  })
  .strict();
export type PlanningPolicyRequest = z.infer<typeof planningPolicyRequestFields>;

/** Validate a requested policy against already-validated defaults (see `createPlanningPolicyRequestSchema`). */
const policyRequestSchemaFor = (configured: PlanningPolicyDefaults) =>
  planningPolicyRequestFields.superRefine((policy, ctx) => {
    if (policy.hvacActive === true && policy.targetCabinTempC === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetCabinTempC'],
        message: 'active HVAC requires a target cabin temperature (no default exists)',
      });
    }
    for (const rule of THRESHOLD_RULES) {
      const lowerSupplied = policy[rule.lower] !== undefined;
      const upperSupplied = policy[rule.upper] !== undefined;
      // Both supplied: checked as given. Both defaulted: the defaults are already consistent.
      if (lowerSupplied && upperSupplied) {
        if (violates(rule, policy)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [rule.upper], message: rule.message });
        continue;
      }
      if (!lowerSupplied && !upperSupplied) continue;
      // One supplied: checked against the configured default it will be combined with.
      const supplied = lowerSupplied ? rule.lower : rule.upper;
      const defaulted = lowerSupplied ? rule.upper : rule.lower;
      if (violates(rule, { [supplied]: policy[supplied], [defaulted]: configured[defaulted] })) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [supplied],
          message: `${rule.message}: ${supplied}=${policy[supplied]} conflicts with the system default ${defaulted}=${configured[defaulted]}; set ${defaulted} explicitly`,
        });
      }
    }
  });

/**
 * Build the requested-policy schema for the configured defaults. Overrides are checked against
 * each other and against the defaults they will be combined with, so a policy accepted by this
 * schema always resolves with the same defaults. Invalid defaults throw
 * `PlanningPolicyDefaultsError` when building (a configuration error, not a request error).
 */
export function createPlanningPolicyRequestSchema(defaults: PlanningPolicyDefaults = ARCHITECTURE_POLICY_DEFAULTS) {
  return policyRequestSchemaFor(configuredDefaults(defaults));
}

/**
 * Build the request schema for the configured policy defaults; the policy is validated as by
 * `createPlanningPolicyRequestSchema(defaults)`. Invalid defaults throw `PlanningPolicyDefaultsError`.
 */
export function createTripPlanRequestSchema(defaults: PlanningPolicyDefaults = ARCHITECTURE_POLICY_DEFAULTS) {
  const configured = configuredDefaults(defaults);
  return z
    .object({
      intent: tripPlanIntentSchema,
      ev: tripPlanEvRequestSchema.optional(),
      policy: policyRequestSchemaFor(configured).optional(),
      conditions: z
        .object({
          /** Absent = payload NOT_MODELLED (never estimated from traveler count). */
          payloadKg: z.number().nonnegative().optional(),
          /** Absent = taken from a weather forecast if one exists, otherwise NOT_MODELLED. */
          ambientTemperatureC: z.number().min(-60).max(60).optional(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .superRefine((req, ctx) => {
      if (req.intent.mode === 'EV' && !req.ev) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ev'], message: 'EV planning requires vehicle information' });
      }
      if (req.intent.mode !== 'EV' && req.ev) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ev'], message: 'vehicle information is only for EV mode' });
      }
    });
}

/** Request schema for the baseline (ARCHITECTURE §8) policy defaults. */
export const tripPlanRequestSchema = createTripPlanRequestSchema();
export type TripPlanRequest = z.infer<typeof tripPlanRequestSchema>;

// ---------- Policy ----------

export const PolicySourceEnum = {
  USER_SELECTED: 'USER_SELECTED',
  SYSTEM_DEFAULT: 'SYSTEM_DEFAULT',
} as const;
export type PolicySource = (typeof PolicySourceEnum)[keyof typeof PolicySourceEnum];

const policyValue = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({ value: valueSchema, source: z.nativeEnum(PolicySourceEnum) }).strict();
const userSelectedValue = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({ value: valueSchema, source: z.literal(PolicySourceEnum.USER_SELECTED) }).strict();

/**
 * Resolved planning policy. Each threshold records whether the user chose it or it came from the
 * configured system defaults; comfort settings exist only when the user selected them.
 */
export const planningPolicySchema = z
  .object({
    minimumArrivalSocPercent: policyValue(percent),
    targetArrivalSocPercent: policyValue(percent),
    chargingTargetSocPercent: policyValue(percent),
    targetCabinTempC: userSelectedValue(z.number().min(16).max(30)).nullable(),
    hvacActive: userSelectedValue(z.boolean()).nullable(),
  })
  .strict()
  .superRefine((p, ctx) => {
    const values = {
      minimumArrivalSocPercent: p.minimumArrivalSocPercent.value,
      targetArrivalSocPercent: p.targetArrivalSocPercent.value,
      chargingTargetSocPercent: p.chargingTargetSocPercent.value,
    };
    for (const rule of THRESHOLD_RULES) {
      if (violates(rule, values)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [rule.upper], message: rule.message });
    }
    if (p.hvacActive?.value === true && p.targetCabinTempC === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetCabinTempC'],
        message: 'active HVAC requires a target cabin temperature',
      });
    }
  });
export type PlanningPolicy = z.infer<typeof planningPolicySchema>;

/** Why a policy could not be resolved: the request, the configured defaults, or (defensively) the result. */
export type PlanningPolicyIssueSource = 'REQUEST' | 'DEFAULTS' | 'RESOLVED';
export type PlanningPolicyIssue = { source: PlanningPolicyIssueSource; path: (string | number)[]; message: string };
export type PlanningPolicyResolution =
  | { ok: true; policy: PlanningPolicy }
  | { ok: false; issues: PlanningPolicyIssue[] };

const policyIssues = (source: PlanningPolicyIssueSource, error: z.ZodError): PlanningPolicyResolution => ({
  ok: false,
  issues: error.issues.map((issue) => ({ source, ...normalizeIssue(issue) })),
});

/**
 * Resolve a requested policy: user values tagged USER_SELECTED, omitted thresholds take the
 * configured defaults tagged SYSTEM_DEFAULT (§8). Never throws: the defaults, the request (also
 * against those defaults) and the resolved policy are all validated, and any problem is returned
 * as issues. Inputs are `unknown` because both may come from outside the type system (request
 * bodies, deployment configuration).
 */
export function resolvePlanningPolicy(
  request: unknown = {},
  defaults: unknown = ARCHITECTURE_POLICY_DEFAULTS,
): PlanningPolicyResolution {
  const configured = planningPolicyDefaultsSchema.safeParse(defaults);
  if (!configured.success) return policyIssues('DEFAULTS', configured.error);
  const requested = policyRequestSchemaFor(configured.data).safeParse(request);
  if (!requested.success) return policyIssues('REQUEST', requested.error);
  const policy = requested.data;
  const pick = (key: ThresholdKey) => {
    const value = policy[key];
    return value !== undefined
      ? { value, source: PolicySourceEnum.USER_SELECTED }
      : { value: configured.data[key], source: PolicySourceEnum.SYSTEM_DEFAULT };
  };
  const resolved = planningPolicySchema.safeParse({
    minimumArrivalSocPercent: pick('minimumArrivalSocPercent'),
    targetArrivalSocPercent: pick('targetArrivalSocPercent'),
    chargingTargetSocPercent: pick('chargingTargetSocPercent'),
    targetCabinTempC:
      policy.targetCabinTempC !== undefined
        ? { value: policy.targetCabinTempC, source: PolicySourceEnum.USER_SELECTED }
        : null,
    hvacActive: policy.hvacActive !== undefined ? { value: policy.hvacActive, source: PolicySourceEnum.USER_SELECTED } : null,
  });
  return resolved.success ? { ok: true, policy: resolved.data } : policyIssues('RESOLVED', resolved.error);
}

// ---------- Vehicle snapshot ----------

const profileOrUser: [typeof InputSourceEnum.VEHICLE_PROFILE, typeof InputSourceEnum.USER_ENTERED] = [
  InputSourceEnum.VEHICLE_PROFILE,
  InputSourceEnum.USER_ENTERED,
];

/** Vehicle facts as resolved at planning time. Unknown facts are null, never defaulted. */
export const evVehicleSnapshotSchema = z
  .object({
    vehicleId: z.string().uuid().nullable(),
    label: z.string().min(1).nullable(),
    batteryCapacityKwh: sourcedValue(z.number().positive(), profileOrUser),
    /** null = UNKNOWN; the energy section is then UNAVAILABLE (never estimated from battery capacity). */
    usableCapacityKwh: sourcedValue(z.number().positive(), profileOrUser).nullable(),
    baseConsumptionKwhPerKm: sourcedValue(z.number().positive(), profileOrUser),
    connectorCompatibility: vehicleConnectorCompatibilitySchema,
    maxDcChargeKw: sourcedValue(z.number().positive(), profileOrUser).nullable(),
    maxAcChargeKw: sourcedValue(z.number().positive(), profileOrUser).nullable(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.usableCapacityKwh !== null && v.usableCapacityKwh.value > v.batteryCapacityKwh.value) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['usableCapacityKwh'],
        message: 'usable capacity cannot exceed battery capacity',
      });
    }
    if (v.vehicleId !== null) return;
    const profileSourced = [
      v.batteryCapacityKwh,
      v.usableCapacityKwh,
      v.baseConsumptionKwhPerKm,
      v.maxDcChargeKw,
      v.maxAcChargeKw,
      v.connectorCompatibility.status === 'KNOWN' ? v.connectorCompatibility : null,
    ].some((f) => f?.source === InputSourceEnum.VEHICLE_PROFILE);
    if (profileSourced) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['vehicleId'],
        message: 'VEHICLE_PROFILE values require a stored vehicle (vehicleId)',
      });
    }
  });
export type EvVehicleSnapshot = z.infer<typeof evVehicleSnapshotSchema>;

// ---------- TripPlan ----------

export const TRIP_PLAN_SCHEMA_VERSION = 1 as const;

export const routeSectionSchema = planSection(routeResultSchema);
export const energySectionSchema = planSection(energyResultSchema);
export const chargingSectionSchema = planSection(chargingPlanSchema);
export type ChargingSection = z.infer<typeof chargingSectionSchema>;
export const placesSectionSchema = planSection(corridorPlacesSchema);
export const weatherSectionSchema = planSection(corridorWeatherSchema);
export const safetySectionSchema = planSection(safetyAdvisoriesSchema);
export const itinerarySectionSchema = planSection(tripPlanItinerarySchema);

export const planWarningSchema = z
  .object({
    code: planIssueCodeSchema,
    section: planSectionNameSchema,
    message: z.string().min(1),
  })
  .strict();
export type PlanWarning = z.infer<typeof planWarningSchema>;

const tripPlanHeaderFields = {
  schemaVersion: z.literal(TRIP_PLAN_SCHEMA_VERSION),
  planId: z.string().uuid(),
  tripId: z.string().uuid().nullable(),
  generatedAt: z.string().datetime(),
  intent: tripPlanIntentSchema,
  vehicle: evVehicleSnapshotSchema.nullable(),
  policy: planningPolicySchema,
  warnings: z.array(planWarningSchema),
};

/** Persisted plan: terminal section states only. */
const tripPlanObjectSchema = z
  .object({
    ...tripPlanHeaderFields,
    route: routeSectionSchema,
    energy: energySectionSchema,
    charging: chargingSectionSchema,
    places: placesSectionSchema,
    weather: weatherSectionSchema,
    safety: safetySectionSchema,
    itinerary: itinerarySectionSchema,
  })
  .strict();

/** Plan while it is being computed: sections may also be REQUESTED or CALCULATING. */
const tripPlanProgressObjectSchema = z
  .object({
    ...tripPlanHeaderFields,
    route: planSectionProgress(routeResultSchema),
    energy: planSectionProgress(energyResultSchema),
    charging: planSectionProgress(chargingPlanSchema),
    places: planSectionProgress(corridorPlacesSchema),
    weather: planSectionProgress(corridorWeatherSchema),
    safety: planSectionProgress(safetyAdvisoriesSchema),
    itinerary: planSectionProgress(tripPlanItinerarySchema),
  })
  .strict();

type TripPlanProgressShape = z.infer<typeof tripPlanProgressObjectSchema>;

const SECTION_NAMES = {
  route: 'ROUTE',
  energy: 'ENERGY',
  charging: 'CHARGING',
  places: 'PLACES',
  weather: 'WEATHER',
  safety: 'SAFETY',
  itinerary: 'ITINERARY',
} as const satisfies Record<string, PlanSectionName>;
type SectionKey = keyof typeof SECTION_NAMES;
const SECTION_KEYS = Object.keys(SECTION_NAMES) as SectionKey[];
const SECTION_KEY_BY_NAME: Readonly<Record<PlanSectionName, SectionKey>> = {
  ROUTE: 'route',
  ENERGY: 'energy',
  CHARGING: 'charging',
  PLACES: 'places',
  WEATHER: 'weather',
  SAFETY: 'safety',
  ITINERARY: 'itinerary',
};

/** The parts of any section that state checks need. */
type SectionView =
  | { status: 'REQUESTED' | 'CALCULATING' | 'READY' | 'STALE' | 'NOT_APPLICABLE' }
  | { status: 'FAILED'; error: { code: PlanIssueCode } }
  | { status: 'UNAVAILABLE'; reason: { code: PlanIssueCode; dependsOn: PlanSectionName | null } };

const hasData = (s: { status: PlanSectionStatus }) => s.status === 'READY' || s.status === 'STALE';
const isPending = (s: { status: PlanSectionStatus }) => s.status === 'REQUESTED' || s.status === 'CALCULATING';
/** Finished without producing data: FAILED, UNAVAILABLE or NOT_APPLICABLE. */
const settledWithoutData = (s: { status: PlanSectionStatus }) => !hasData(s) && !isPending(s);

type Sourced = { value: number; source: string };
const sameSourced = (a: Sourced, b: Sourced | null) => b !== null && a.value === b.value && a.source === b.source;

const addDateDays = (isoDay: string, days: number) => {
  const d = new Date(`${isoDay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Shortest charge time physically allowed, accounting for rounding of SOC values (1 s slack). */
const CHARGE_TIME_SLACK_SECONDS = 1;
/** Tolerance for comparing derived percentages. */
const PERCENT_EPSILON = 1e-6;

function validateTripPlan(plan: TripPlanProgressShape, ctx: z.RefinementCtx): void {
  const issue = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  const isEv = plan.intent.mode === 'EV';
  const section = (key: SectionKey): SectionView => plan[key];

  const routeData = plan.route.status === 'READY' || plan.route.status === 'STALE' ? plan.route.data : null;
  const energyData = plan.energy.status === 'READY' || plan.energy.status === 'STALE' ? plan.energy.data : null;
  const chargingData = plan.charging.status === 'READY' || plan.charging.status === 'STALE' ? plan.charging.data : null;
  const placesData = plan.places.status === 'READY' || plan.places.status === 'STALE' ? plan.places.data : null;
  const weatherData = plan.weather.status === 'READY' || plan.weather.status === 'STALE' ? plan.weather.data : null;
  const safetyData = plan.safety.status === 'READY' || plan.safety.status === 'STALE' ? plan.safety.data : null;
  const itineraryData =
    plan.itinerary.status === 'READY' || plan.itinerary.status === 'STALE' ? plan.itinerary.data : null;

  // Vehicle and EV-only sections follow the journey mode.
  if (isEv !== (plan.vehicle !== null)) issue(['vehicle'], 'a vehicle snapshot is required for, and only for, EV mode');
  for (const key of ['energy', 'charging'] as const) {
    const notApplicable = plan[key].status === 'NOT_APPLICABLE';
    if (isEv && notApplicable) issue([key, 'status'], `${key} cannot be NOT_APPLICABLE in EV mode`);
    if (!isEv && !notApplicable) issue([key, 'status'], `${key} must be NOT_APPLICABLE outside EV mode`);
  }
  for (const key of ['route', 'places', 'weather', 'safety', 'itinerary'] as const) {
    if (plan[key].status === 'NOT_APPLICABLE') issue([key, 'status'], `${key} is never NOT_APPLICABLE`);
  }

  // Issue codes must fit the section; a dependency must exist and have finished without data.
  for (const key of SECTION_KEYS) {
    const s = section(key);
    const name = SECTION_NAMES[key];
    if (s.status === 'FAILED' && !PLAN_SECTION_ISSUE_CODES[name].includes(s.error.code)) {
      issue([key, 'error', 'code'], `${s.error.code} is not a valid failure for the ${name} section`);
    }
    if (s.status !== 'UNAVAILABLE') continue;
    const { code, dependsOn } = s.reason;
    if (!PLAN_SECTION_ISSUE_CODES[name].includes(code)) {
      issue([key, 'reason', 'code'], `${code} is not a valid reason for the ${name} section`);
    }
    if (dependsOn === null) continue;
    if (!PLAN_SECTION_DEPENDENCIES[name].includes(dependsOn)) {
      issue([key, 'reason', 'dependsOn'], `${name} does not depend on ${dependsOn}`);
    } else if (!settledWithoutData(section(SECTION_KEY_BY_NAME[dependsOn]))) {
      issue([key, 'reason', 'dependsOn'], `${dependsOn} has not finished without data, so ${name} cannot depend on it`);
    }
  }

  // A section needs its inputs: no data without them, and no attempt (or pending work) once an
  // input has finished without data.
  const requireInput = (inputKey: SectionKey, dependents: readonly SectionKey[], what: string) => {
    const input = section(inputKey);
    for (const key of dependents) {
      const s = section(key);
      if (!hasData(input) && hasData(s)) issue([key, 'status'], `${key} cannot have data without ${what}`);
      if (settledWithoutData(input) && (s.status === 'FAILED' || isPending(s))) {
        issue([key, 'status'], `${key} cannot be ${s.status} without ${what}; it is UNAVAILABLE`);
      }
    }
  };
  requireInput('route', ['energy', 'charging', 'places', 'weather', 'safety', 'itinerary'], 'a route');
  if (isEv) requireInput('energy', ['charging'], 'an energy result');

  // Vehicle facts feed the energy engine unchanged; unknown usable capacity is never substituted.
  const vehicle = plan.vehicle;
  if (vehicle) {
    if (vehicle.usableCapacityKwh === null) {
      if (energyData) issue(['energy', 'status'], 'usable battery capacity is unknown, so there is no energy estimate');
      if (plan.energy.status === 'FAILED') {
        issue(['energy', 'status'], 'unknown usable capacity makes energy UNAVAILABLE (VEHICLE_FACTS_MISSING), not FAILED');
      }
    }
    if (energyData) {
      const inputsPath = ['energy', 'data', 'inputs'];
      if (!sameSourced(energyData.inputs.usableCapacityKwh, vehicle.usableCapacityKwh)) {
        issue([...inputsPath, 'usableCapacityKwh'], 'energy must use the usable capacity of the vehicle snapshot');
      }
      if (!sameSourced(energyData.inputs.baseConsumptionKwhPerKm, vehicle.baseConsumptionKwhPerKm)) {
        issue([...inputsPath, 'baseConsumptionKwhPerKm'], 'energy must use the base consumption of the vehicle snapshot');
      }
    }
  }

  // Every route-relative position lies on the route.
  if (routeData) {
    const length = routeData.distanceMeters;
    const within = (path: (string | number)[], meters: number | null) => {
      if (meters !== null && meters > length) issue(path, `position ${meters} m lies beyond the end of the route (${length} m)`);
    };
    if (energyData) {
      energyData.socProfile.forEach((p, i) => within(['energy', 'data', 'socProfile', i, 'distanceMeters'], p.distanceMeters));
      energyData.segments.forEach((s, i) => within(['energy', 'data', 'segments', i, 'toMeters'], s.toMeters));
      within(['energy', 'data', 'minimumSoc', 'atDistanceMeters'], energyData.minimumSoc.atDistanceMeters);
    }
    if (chargingData?.outcome === ChargingOutcomeEnum.STOPS_PLANNED) {
      chargingData.stops.forEach((s, i) => within(['charging', 'data', 'stops', i, 'routeDistanceMeters'], s.routeDistanceMeters));
    }
    if (chargingData?.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN) {
      chargingData.candidates.forEach((c, i) =>
        within(['charging', 'data', 'candidates', i, 'routeDistanceMeters'], c.routeDistanceMeters),
      );
    }
    placesData?.places.forEach((p, i) => within(['places', 'data', 'places', i, 'routeDistanceMeters'], p.routeDistanceMeters));
    weatherData?.checkpoints.forEach((c, i) =>
      within(['weather', 'data', 'checkpoints', i, 'routeDistanceMeters'], c.routeDistanceMeters),
    );
    safetyData?.advisories.forEach((a, i) =>
      within(['safety', 'data', 'advisories', i, 'routeDistanceMeters'], a.routeDistanceMeters),
    );
  }

  // Energy reflects the resolved policy.
  const minimumArrivalSoc = plan.policy.minimumArrivalSocPercent.value;
  if (energyData) {
    const below = energyData.minimumSoc.percent.value < minimumArrivalSoc;
    if (energyData.belowMinimumReserve !== below) {
      issue(['energy', 'data', 'belowMinimumReserve'], 'belowMinimumReserve must match the policy minimum arrival SOC');
    }
    const hvac = energyData.inputs.hvac;
    if (plan.policy.hvacActive === null) {
      if (hvac.status !== 'NOT_MODELLED') issue(['energy', 'data', 'inputs', 'hvac'], 'HVAC was not selected, so it is NOT_MODELLED');
    } else if (
      hvac.status !== 'MODELLED' ||
      hvac.active !== plan.policy.hvacActive.value ||
      hvac.targetCabinTempC !== (plan.policy.targetCabinTempC?.value ?? null)
    ) {
      issue(['energy', 'data', 'inputs', 'hvac'], 'HVAC input must match the planning policy');
    }
  }

  // Charging agrees with the vehicle, the policy and the energy result.
  if (chargingData) {
    if (vehicle && !sameConnectorCompatibility(chargingData.vehicleCompatibility, vehicle.connectorCompatibility)) {
      issue(['charging', 'data', 'vehicleCompatibility'], 'charging compatibility must match the vehicle snapshot');
    }
    if (chargingData.outcome === ChargingOutcomeEnum.NOT_REQUIRED && energyData?.belowMinimumReserve) {
      issue(['charging', 'data', 'outcome'], 'charging cannot be NOT_REQUIRED when energy falls below the minimum reserve');
    }
    const stations =
      chargingData.outcome === ChargingOutcomeEnum.STOPS_PLANNED
        ? { list: 'stops', items: chargingData.stops }
        : chargingData.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN
          ? { list: 'candidates', items: chargingData.candidates }
          : { list: 'none', items: [] };
    stations.items.forEach((s, i) => {
      const margin = s.arrivalSocPercent.value - minimumArrivalSoc;
      if (Math.abs(s.reachability.arrivalMarginPercent - margin) > PERCENT_EPSILON) {
        issue(
          ['charging', 'data', stations.list, i, 'reachability', 'arrivalMarginPercent'],
          'arrival margin must equal the arrival SOC minus the policy minimum arrival SOC',
        );
      }
    });
    if (chargingData.outcome === ChargingOutcomeEnum.STOPS_PLANNED) {
      if (chargingData.finalArrivalSocPercent.value < minimumArrivalSoc) {
        issue(['charging', 'data', 'finalArrivalSocPercent'], 'planned stops must keep the final arrival SOC above the minimum reserve');
      }
      const vehicleLimits: number[] = [];
      if (vehicle?.maxDcChargeKw) vehicleLimits.push(vehicle.maxDcChargeKw.value);
      if (vehicle?.maxAcChargeKw) vehicleLimits.push(vehicle.maxAcChargeKw.value);
      chargingData.stops.forEach((stop, i) => {
        const path = ['charging', 'data', 'stops', i];
        if (stop.effectivePowerKw !== null) {
          if (vehicleLimits.length === 0) {
            issue([...path, 'effectivePowerKw'], 'effective power requires a known vehicle charge limit');
          } else if ((stop.effectivePowerKw.upper ?? stop.effectivePowerKw.value) > Math.max(...vehicleLimits)) {
            issue([...path, 'effectivePowerKw'], 'effective power exceeds the vehicle charge limit');
          }
        }
        if (energyData) {
          const addedKwh =
            ((stop.departureSocPercent - stop.arrivalSocPercent.value) / 100) * energyData.inputs.usableCapacityKwh.value;
          const minimumSeconds = (addedKwh / stop.stationPowerKw) * 3600;
          const fastest = stop.estimatedChargeSeconds.lower ?? stop.estimatedChargeSeconds.value;
          if (fastest + CHARGE_TIME_SLACK_SECONDS < minimumSeconds) {
            issue(
              [...path, 'estimatedChargeSeconds'],
              `adding ${addedKwh.toFixed(2)} kWh at ${stop.stationPowerKw} kW takes at least ${Math.round(minimumSeconds)} s`,
            );
          }
        }
      });
    }
  }

  // Itinerary: references resolve to objects in this plan, and items follow the journey.
  if (!itineraryData) return;
  const stops = new Map(
    chargingData?.outcome === ChargingOutcomeEnum.STOPS_PLANNED ? chargingData.stops.map((s) => [s.stationId, s] as const) : [],
  );
  const places = new Map(placesData ? placesData.places.map((p) => [p.place.id, p] as const) : []);
  const advisoryIds = new Set(safetyData ? safetyData.advisories.map((a) => a.id) : []);
  const checkpointIds = new Set(weatherData ? weatherData.checkpoints.map((c) => c.id) : []);
  const daysPath = ['itinerary', 'data', 'days'];

  if (itineraryData.days.length > plan.intent.durationDays) {
    issue(daysPath, 'itinerary has more days than the trip duration');
  }
  itineraryData.days.forEach((day, d) => {
    if (day.date !== addDateDays(plan.intent.startDate, day.dayNumber - 1)) {
      issue([...daysPath, d, 'date'], 'day date must follow the trip start date');
    }
  });

  const entries = itineraryData.days.flatMap((day, d) =>
    day.items.map((item, i) => ({
      item,
      dayNumber: day.dayNumber,
      first: d === 0 && i === 0,
      lastOfDay: i === day.items.length - 1,
      path: [...daysPath, d, 'items', i],
    })),
  );
  const departs = entries.filter((e) => e.item.kind === 'DEPART');
  if (departs.length !== 1) issue(daysPath, `exactly one DEPART item is required (found ${departs.length})`);
  else if (!departs[0].first) issue(departs[0].path, 'DEPART must be the first item of day 1');
  const arrivals = entries.filter((e) => e.item.kind === 'ARRIVE');
  if (arrivals.length !== 1) issue(daysPath, `exactly one ARRIVE item is required (found ${arrivals.length})`);
  const arriveAt = entries.findIndex((e) => e.item.kind === 'ARRIVE');

  let routeCursor = 0;
  const visitedStops = new Set<string>();
  entries.forEach((entry, n) => {
    const { item, path } = entry;
    const ref = item.ref;
    if ((item.kind === 'DRIVE' || item.kind === 'CHARGING_STOP') && arriveAt !== -1 && n > arriveAt) {
      issue(path, `${item.kind} cannot come after ARRIVE`);
    }
    if (item.kind === 'OVERNIGHT') {
      if (!entry.lastOfDay) issue(path, 'OVERNIGHT must be the last item of its day');
      if (entry.dayNumber >= plan.intent.durationDays) issue(path, 'there is no overnight stay after the last trip day');
    }
    if (ref.type === 'ROUTE_SEGMENT') {
      if (routeData === null || ref.toMeters > routeData.distanceMeters) issue([...path, 'ref'], 'route segment lies outside the route');
      if (ref.fromMeters < routeCursor) issue([...path, 'ref'], 'route items must follow route order without overlapping');
      routeCursor = Math.max(routeCursor, ref.toMeters);
    }
    if (ref.type === 'CHARGING_STOP') {
      const stop = stops.get(ref.stationId);
      if (!stop) {
        issue([...path, 'ref'], 'charging stop is not a planned stop in this plan');
      } else {
        if (visitedStops.has(ref.stationId)) issue([...path, 'ref'], 'a charging stop appears only once');
        visitedStops.add(ref.stationId);
        if (stop.routeDistanceMeters < routeCursor) issue([...path, 'ref'], 'route items must follow route order');
        routeCursor = Math.max(routeCursor, stop.routeDistanceMeters);
      }
    }
    if (ref.type === 'PLACE') {
      const place = places.get(ref.placeId);
      if (!place) issue([...path, 'ref'], 'place is not in this plan');
      else if (item.kind === 'OVERNIGHT' && place.place.category !== PlaceTypeEnum.HOTEL) {
        issue([...path, 'ref'], 'an overnight stay must reference a HOTEL place');
      }
    }
    if (item.weatherAlternative) {
      if (!places.has(item.weatherAlternative.originalPlaceId)) {
        issue([...path, 'weatherAlternative', 'originalPlaceId'], 'original place is not in this plan');
      }
      if (!checkpointIds.has(item.weatherAlternative.weatherCheckpointId)) {
        issue([...path, 'weatherAlternative', 'weatherCheckpointId'], 'weather checkpoint is not in this plan');
      }
    }
    item.warningRefs.forEach((w, j) => {
      const unresolved =
        (w.type === 'SAFETY_ADVISORY' && !advisoryIds.has(w.advisoryId)) ||
        (w.type === 'WEATHER_CHECKPOINT' && !checkpointIds.has(w.checkpointId));
      if (unresolved) issue([...path, 'warningRefs', j], 'warning reference is not in this plan');
    });
  });
  // A planned stop is part of the journey: the itinerary must not drop it.
  for (const stationId of stops.keys()) {
    if (!visitedStops.has(stationId)) issue(daysPath, `planned charging stop ${stationId} is missing from the itinerary`);
  }
}

/** The persisted, canonical TripPlan: every section is in a terminal state. */
export const tripPlanSchema = tripPlanObjectSchema.superRefine(validateTripPlan);
export type TripPlan = z.infer<typeof tripPlanSchema>;

/**
 * A TripPlan while it is being computed (progressive results). Not a persisted plan; the same
 * cross-section rules apply, and work cannot stay pending once an input finished without data.
 */
export const tripPlanProgressSchema = tripPlanProgressObjectSchema.superRefine(validateTripPlan);
export type TripPlanProgress = z.infer<typeof tripPlanProgressSchema>;

export const PlanCompletenessEnum = {
  COMPLETE: 'COMPLETE',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
  IN_PROGRESS: 'IN_PROGRESS',
} as const;
export type PlanCompleteness = (typeof PlanCompletenessEnum)[keyof typeof PlanCompletenessEnum];

/**
 * Derived plan completeness (never stored, so it cannot drift from the sections).
 * - FAILED: the route finished without a result.
 * - IN_PROGRESS: some section is still REQUESTED or CALCULATING (progress plans only).
 * - COMPLETE: every section is READY or NOT_APPLICABLE.
 * - PARTIAL: otherwise.
 * `coreUsable`: route, plus energy and charging in EV mode, have data (PAGES §5.7: the core plan
 * must remain usable when AI or context sections fail).
 */
export function derivePlanCompleteness(plan: TripPlan | TripPlanProgress): {
  completeness: PlanCompleteness;
  coreUsable: boolean;
} {
  const sections: { status: PlanSectionStatus }[] = [
    plan.route,
    plan.energy,
    plan.charging,
    plan.places,
    plan.weather,
    plan.safety,
    plan.itinerary,
  ];
  const isEv = plan.intent.mode === 'EV';
  const coreUsable = hasData(plan.route) && (!isEv || (hasData(plan.energy) && hasData(plan.charging)));
  if (settledWithoutData(plan.route)) return { completeness: PlanCompletenessEnum.FAILED, coreUsable: false };
  if (sections.some(isPending)) return { completeness: PlanCompletenessEnum.IN_PROGRESS, coreUsable };
  const complete = sections.every((s) => s.status === 'READY' || s.status === 'NOT_APPLICABLE');
  return { completeness: complete ? PlanCompletenessEnum.COMPLETE : PlanCompletenessEnum.PARTIAL, coreUsable };
}
