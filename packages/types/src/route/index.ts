import { z } from 'zod';
import { ConnectorType } from '../enums.js';
import { provenanceSchema } from '../provenance/index.js';
import { ChargingOutcomeEnum, supportedConnectorsSchema } from '../plan/charging.js';
import { PLAN_SECTION_DEPENDENCIES, PLAN_SECTION_ISSUE_CODES, PlanSectionStatusEnum } from '../plan/status.js';
import {
  chargingSectionSchema,
  planningPolicySchema,
  type ChargingSection,
  type PlanningPolicy,
} from '../plan/trip-plan.js';

/**
 * Where a planning input came from (R1-G5, D5). Kept apart so no value is shown as more than it is:
 * USER_PROVIDED: entered by the traveler for this plan.
 * SAVED_VEHICLE: read from the traveler's own stored vehicle record (rated battery capacity only).
 * PLANNING_ASSUMPTION: a documented, configurable assumption applied to a known value (the usable share of
 *   a known rated capacity); never a measurement of this vehicle.
 * PLANNING_ESTIMATE: a documented, configurable generic estimate used because no value was given
 *   (energy consumption); never a vehicle-specific or measured value.
 */
export const VehicleInputSourceEnum = {
  USER_PROVIDED: 'USER_PROVIDED',
  SAVED_VEHICLE: 'SAVED_VEHICLE',
  PLANNING_ASSUMPTION: 'PLANNING_ASSUMPTION',
  PLANNING_ESTIMATE: 'PLANNING_ESTIMATE',
} as const;
export type VehicleInputSource = (typeof VehicleInputSourceEnum)[keyof typeof VehicleInputSourceEnum];

/** The vehicle inputs an EV plan was computed from, each with its source (R1-G5). Strict. */
export const plannedVehicleInputsSchema = z
  .object({
    /** Always entered for this trip: no SOC is tracked, so a stored value is never used. */
    startingSocPercent: z.object({ value: z.number().min(0).max(100), source: z.literal('USER_PROVIDED') }).strict(),
    ratedCapacityKwh: z.object({ value: z.number().positive(), source: z.enum(['USER_PROVIDED', 'SAVED_VEHICLE']) }).strict(),
    usableCapacityKwh: z
      .object({ value: z.number().positive(), source: z.literal('PLANNING_ASSUMPTION'), usableFraction: z.number().gt(0).max(1) })
      .strict(),
    consumptionKwhPerKm: z.object({ value: z.number().positive(), source: z.enum(['USER_PROVIDED', 'PLANNING_ESTIMATE']) }).strict(),
  })
  .strict();
export type PlannedVehicleInputs = z.infer<typeof plannedVehicleInputsSchema>;

export const routePlanRequestSchema = z.object({
  origin: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    name: z.string().optional(),
  }),
  destination: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    name: z.string().optional(),
  }),
  vehicleId: z.string().uuid().optional(),
  // R1-G5 (D5): vehicle facts have no defaults. `currentSocPercent` is always required (no SOC is tracked,
  // so a stored vehicle's value is never used). The rated capacity comes from this request or the caller's
  // own `vehicleId`. Consumption is this request's value, or else a labelled PLANNING_ESTIMATE. Enforced by
  // RouteService; see the response's `vehicleInputs` for where each value came from.
  // SOC is a physical 0..100 percentage (as the canonical energy and TripPlan contracts); any planning
  // reserve is a policy threshold, not an input bound.
  currentSocPercent: z.number().finite().min(0).max(100).optional(),
  batteryCapacityKwh: z.number().positive().optional(),
  baseConsumptionKwhKm: z.number().positive().optional(),
  /**
   * Connector types the vehicle supports, as stated by the caller (DEC-052). Absent = connector
   * compatibility UNKNOWN; a stored vehicle's preferred connector is never used in its place.
   */
  supportedConnectors: supportedConnectorsSchema.optional(),
  // Trip conditions are required inputs, never assumed.
  ambientTemperatureC: z.number().min(-30).max(60),
  hvacActive: z.boolean(),
  // Required while HVAC is active (no default exists); enforced when the planning policy is resolved.
  targetCabinTempC: z.number().min(16).max(30).optional(),
  payloadKg: z.number().min(0).max(1000),
  // Planning policy (DEC-051). Omitted = the configured system default, recorded as SYSTEM_DEFAULT in
  // the response's `planningPolicy`; a sent value is USER_SELECTED even when it equals the default.
  /** Minimum arrival SOC (the reserve) in percent. */
  safetyMarginPercent: z.number().min(5).max(30).optional(),
  /** Target arrival SOC in percent. Omitted with a reserve above the default target: the reserve. */
  targetArrivalSocPercent: z.number().min(0).max(100).optional(),
});

export type RoutePlanRequest = z.infer<typeof routePlanRequestSchema>;

/**
 * Whether the legacy energy estimate includes terrain (DEC-048). NOT_MODELLED = elevation was
 * unavailable, so climbs and regeneration are missing from the SOC estimate.
 */
export const terrainModelStateSchema = z.enum(['MODELLED', 'NOT_MODELLED']);
export type TerrainModelState = z.infer<typeof terrainModelStateSchema>;

/**
 * Whether a charging stop is needed to keep the reserve. UNKNOWN = the estimate cannot decide (terrain
 * not modelled); it never means "no charging needed".
 */
export const chargingRequirementSchema = z.enum(['REQUIRED', 'NOT_REQUIRED', 'UNKNOWN']);
export type ChargingRequirement = z.infer<typeof chargingRequirementSchema>;

/** Confidence of the legacy EV energy estimate (route plan and itinerary). */
export const energyAssessmentSchema = z
  .object({
    terrain: terrainModelStateSchema,
    chargingRequirement: chargingRequirementSchema,
  })
  .strict()
  .refine((a) => a.terrain === 'MODELLED' || a.chargingRequirement === 'UNKNOWN', {
    message: 'without terrain the charging requirement cannot be decided',
  });
export type EnergyAssessment = z.infer<typeof energyAssessmentSchema>;

/** @deprecated SOC profile lives in `EnergyResult.socProfile`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export interface RouteWaypoint {
  latitude: number;
  longitude: number;
  /** null = elevation UNAVAILABLE (the elevation provider gave no data); never estimated. */
  elevationMeters: number | null;
  distanceFromStartKm: number;
  estimatedSocPercent: number;
  speedKmh: number;
}

/**
 * @deprecated Use `ChargingStop` / `ChargingCandidate`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate.
 *
 * A display view of one canonical STOPS_PLANNED stop (`legacyChargingStopsFromSection`), never
 * produced from anything else. Values are rounded for display; the canonical section is authoritative.
 */
export interface ChargingStopRecommendation {
  stationId: string;
  stationName: string;
  networkName: string;
  latitude: number;
  longitude: number;
  /** Road detour to the station and back. null = UNKNOWN (not computed); never 0 as a stand-in (DEC-052). */
  detourDistanceKm: number | null;
  arrivalSocPercent: number;
  targetSocPercent: number;
  /**
   * The canonical `estimatedChargeSeconds.value` in minutes: an estimate that assumes the vehicle
   * accepts the station's power (its charge limit is unknown), never a guaranteed duration.
   */
  estimatedChargeMinutes: number;
  chargerPowerKw: number;
  connectorType: ConnectorType;
  /** null = UNKNOWN tariff (no currency is known). Never 0. */
  tariffPerKwh: number | null;
  /** null = UNKNOWN cost. Never 0; legacy totals include known costs only. */
  estimatedCost: number | null;
}

/** @deprecated Use `RouteResult`, `EnergyResult` and `ChargingPlan`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export interface RoutePlanResponse {
  totalDistanceKm: number;
  totalDurationMinutes: number;
  netEnergyConsumedKwh: number;
  /** Where every vehicle input of this plan came from (R1-G5). */
  vehicleInputs: PlannedVehicleInputs;
  departureSocPercent: number;
  projectedArrivalSocPercent: number;
  /** Reserve warning from unrounded simulation, even when elevation is unavailable. */
  belowReserveEstimate?: boolean;
  /**
   * true/false only when the requirement is decided; null when `energyAssessment.chargingRequirement`
   * is UNKNOWN. Never read null (or a missing value) as "no charging needed".
   */
  isChargingRequired: boolean | null;
  /** Whether terrain is modelled and whether charging is required, REQUIRED / NOT_REQUIRED / UNKNOWN. */
  energyAssessment: EnergyAssessment;
  /** The resolved planning policy the energy and charging results were computed with (DEC-051). */
  planningPolicy: PlanningPolicy;
  /**
   * The canonical charging result (DEC-051). Always present: READY with an outcome, FAILED when the
   * station query was attempted and failed, UNAVAILABLE when the energy result cannot decide.
   */
  charging: ChargingSection;
  /**
   * @deprecated Use `charging`. Derived from `charging` (STOPS_PLANNED only); empty for every other
   * state, so an empty list never means "no charging needed" or "no stations".
   */
  chargingStops: ChargingStopRecommendation[];
  /**
   * null = elevation UNAVAILABLE: the energy estimate then excludes terrain (climb and regeneration
   * are not modelled), and the elevation breakdown fields below are null too.
   */
  elevationProfile: {
    totalElevationGainMeters: number;
    totalElevationLossMeters: number;
    maxElevationMeters: number;
    minElevationMeters: number;
  } | null;
  waypoints: RouteWaypoint[];
  routePolylineGeoJson: {
    type: 'LineString';
    coordinates: [number, number][]; // [longitude, latitude]
  };
  breakdown: {
    aerodynamicEnergyKwh: number;
    rollingResistanceEnergyKwh: number;
    /** null = not modelled (elevation unavailable). */
    elevationNetEnergyKwh: number | null;
    /** null = not modelled (elevation unavailable). */
    regenerativeRecoveryKwh: number | null;
    hvacAuxiliaryEnergyKwh: number;
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The legacy `chargingStops` view of a charging section: one entry per canonical stop of a READY or
 * STALE STOPS_PLANNED plan, and an empty list for every other state or outcome.
 */
export function legacyChargingStopsFromSection(section: ChargingSection): ChargingStopRecommendation[] {
  if (section.status !== PlanSectionStatusEnum.READY && section.status !== PlanSectionStatusEnum.STALE) return [];
  if (section.data.outcome !== ChargingOutcomeEnum.STOPS_PLANNED) return [];
  return section.data.stops.map((stop) => ({
    stationId: stop.stationId,
    stationName: stop.stationName,
    networkName: stop.networkName,
    latitude: stop.location.latitude,
    longitude: stop.location.longitude,
    detourDistanceKm: stop.detourDistanceMeters === null ? null : round1(stop.detourDistanceMeters / 1000),
    arrivalSocPercent: round1(stop.arrivalSocPercent.value),
    targetSocPercent: stop.departureSocPercent,
    estimatedChargeMinutes: Math.round(stop.estimatedChargeSeconds.value / 60),
    chargerPowerKw: stop.stationPowerKw,
    connectorType: stop.connectorType,
    tariffPerKwh: stop.tariff?.perKwh ?? null,
    estimatedCost: stop.estimatedCost?.amount.value ?? null,
  }));
}

/** Tolerance for comparing a margin with the difference it is computed from. Never applied to a reserve check. */
const MARGIN_EPSILON = 1e-6;

/** The charging-related parts of a route plan or itinerary response, for `chargingConsistencyIssues`. */
export interface ChargingConsistencyInput {
  /** null only for a non-EV trip. */
  planningPolicy: PlanningPolicy | null;
  /** null only for a non-EV trip. */
  energyAssessment: EnergyAssessment | null;
  charging: ChargingSection;
  /** The legacy view, when the response carries one; it must equal the view derived from `charging`. */
  chargingStops?: ChargingStopRecommendation[];
}

/**
 * Cross-checks a charging section against the resolved policy, the energy assessment and the legacy
 * view (DEC-051). Returns the violations; empty = consistent. Reserve checks compare the canonical
 * (unrounded) values with the policy minimum exactly, so rounding cannot hide a reserve violation.
 */
export function chargingConsistencyIssues(input: ChargingConsistencyInput): string[] {
  const parsed = chargingSectionSchema.safeParse(input.charging);
  if (!parsed.success) {
    return [`charging section is invalid: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`];
  }
  const issues: string[] = [];
  const charging = parsed.data;
  const nonEv = input.energyAssessment === null;
  if (nonEv !== (charging.status === PlanSectionStatusEnum.NOT_APPLICABLE)) {
    issues.push('charging is NOT_APPLICABLE exactly when there is no EV energy assessment');
  }
  if (nonEv !== (input.planningPolicy === null)) {
    issues.push('a planning policy is resolved exactly for an EV trip');
  }
  if (input.planningPolicy !== null && !planningPolicySchema.safeParse(input.planningPolicy).success) {
    issues.push('planning policy is invalid');
  }
  if (charging.status === PlanSectionStatusEnum.FAILED || charging.status === PlanSectionStatusEnum.UNAVAILABLE) {
    const reason = charging.status === PlanSectionStatusEnum.FAILED ? charging.error : charging.reason;
    if (!PLAN_SECTION_ISSUE_CODES.CHARGING.includes(reason.code)) {
      issues.push(`${reason.code} is not a charging issue code`);
    }
    if ('dependsOn' in reason && reason.dependsOn !== null && !PLAN_SECTION_DEPENDENCIES.CHARGING.includes(reason.dependsOn)) {
      issues.push(`charging cannot depend on ${reason.dependsOn}`);
    }
  }
  if (
    input.chargingStops !== undefined &&
    JSON.stringify(input.chargingStops) !== JSON.stringify(legacyChargingStopsFromSection(charging))
  ) {
    issues.push('chargingStops must equal the stops derived from the charging section');
  }

  if (charging.status !== PlanSectionStatusEnum.READY && charging.status !== PlanSectionStatusEnum.STALE) return issues;
  const plan = charging.data;
  if (plan.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN) {
    // A candidate is never a confirmed stop: not in the legacy stops, never marked confirmed (DEC-052).
    const candidateIds = new Set(plan.candidates.map((c) => c.stationId));
    if (input.chargingStops?.some((s) => candidateIds.has(s.stationId))) {
      issues.push('a charging candidate must never appear among the charging stops');
    }
    plan.candidates.forEach((c, i) => {
      if (c.stopEligibility.confirmed !== false || c.stopEligibility.reasons.length === 0) {
        issues.push(`candidate ${i} must be unconfirmed and say why`);
      }
    });
  }
  if (plan.outcome === ChargingOutcomeEnum.NOT_REQUIRED && input.energyAssessment?.chargingRequirement !== 'NOT_REQUIRED') {
    issues.push('charging can be NOT_REQUIRED only when the energy assessment is NOT_REQUIRED');
  }
  if (input.planningPolicy === null) return issues;
  const minimum = input.planningPolicy.minimumArrivalSocPercent.value;
  const chargingTarget = input.planningPolicy.chargingTargetSocPercent.value;
  const stations =
    plan.outcome === ChargingOutcomeEnum.STOPS_PLANNED
      ? plan.stops
      : plan.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN
        ? plan.candidates
        : [];
  stations.forEach((s, i) => {
    if (s.arrivalSocPercent.value < minimum) {
      issues.push(`station ${i} arrives below the policy minimum arrival SOC`);
    }
    if (Math.abs(s.reachability.arrivalMarginPercent - (s.arrivalSocPercent.value - minimum)) > MARGIN_EPSILON) {
      issues.push(`station ${i} arrival margin must equal its arrival SOC minus the policy minimum`);
    }
  });
  if (plan.outcome === ChargingOutcomeEnum.STOPS_PLANNED) {
    plan.stops.forEach((stop, i) => {
      if (stop.departureSocPercent !== chargingTarget) {
        issues.push(`stop ${i} must depart at the policy charging target SOC`);
      }
    });
    if (plan.finalArrivalSocPercent.value < minimum) {
      issues.push('the final arrival SOC is below the policy minimum arrival SOC');
    }
  }
  return issues;
}

/** @deprecated Use `Vehicle` (vehicle/) or `EvVehicleSnapshot`. Replaced by the canonical TripPlan contracts in `plan/`; removed once all consumers migrate. */
export interface VehicleDto {
  id: string;
  userId?: string;
  fleetId?: string | null;
  make: string;
  model: string;
  year: number;
  batteryCapacityKwh: number;
  usableCapacityKwh: number;
  currentSocPercent: number;
  preferredConnector: ConnectorType | string;
  baseConsumptionKwhKm: number;
  odometerKm: number;
  createdAt?: string;
  updatedAt?: string;
}

/** Persisted route record (Phase 1 contract). Geometry and metrics are provider/engine output only. */
export const persistedRouteSchema = z.object({
  id: z.string().uuid(),
  tripId: z.string().uuid(),
  provider: z.string().min(1),
  providerRouteId: z.string().nullable().optional(),
  origin: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  destination: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  distanceMeters: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative(),
  encodedPolyline: z.string().nullable().optional(),
  isSelected: z.boolean(),
  provenance: provenanceSchema,
  createdAt: z.string().datetime(),
});
export type PersistedRoute = z.infer<typeof persistedRouteSchema>;

export * from './planner-request.js';
