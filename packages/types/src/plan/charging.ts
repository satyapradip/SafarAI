import { z } from 'zod';
import {
  AvailabilityStateEnum,
  FreshnessStateEnum,
  availabilityStateSchema,
  bookingCapabilitySchema,
  connectorTypeSchema,
  freshnessStateSchema,
  type ConnectorType,
} from '../enums.js';
import { strictProvenanceSchema } from '../provenance/index.js';
import { InputSourceEnum, strictGeoPointSchema } from './status.js';
import { currencyCodeSchema } from './currency.js';
import { nonNegativeEstimateSchema, positiveEstimateSchema, socEstimateSchema } from './energy.js';

/**
 * Charging plan (ARCHITECTURE §10–12, FR-07..11, PAGES §5.8/§7.3, RULES §5/§8).
 *
 * - A connector is never assumed: unknown vehicle connector data yields COMPATIBILITY_UNKNOWN.
 * - Recommended stops exist only with known compatibility and are always COMPATIBLE.
 * - With unknown compatibility, stations may be listed as candidates labelled
 *   "compatibility unknown"; a candidate carries no selected connector.
 * - Unknown tariff, availability and booking capability stay unknown.
 * - Money always carries an explicit ISO 4217 currency; none is assumed.
 */

const uniqueConnectors = (list: ConnectorType[]) => new Set(list).size === list.length;

export const vehicleConnectorCompatibilitySchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('KNOWN'),
      supportedConnectors: z.array(connectorTypeSchema).min(1).refine(uniqueConnectors, 'duplicate connector'),
      source: z.enum([InputSourceEnum.USER_ENTERED, InputSourceEnum.VEHICLE_PROFILE]),
    })
    .strict(),
  z.object({ status: z.literal('UNKNOWN'), reason: z.literal('NO_CONNECTOR_DATA') }).strict(),
]);
export type VehicleConnectorCompatibility = z.infer<typeof vehicleConnectorCompatibilitySchema>;

/** Same compatibility facts; the order of supported connectors is not significant. */
export function sameConnectorCompatibility(a: VehicleConnectorCompatibility, b: VehicleConnectorCompatibility): boolean {
  if (a.status === 'UNKNOWN' || b.status === 'UNKNOWN') return a.status === b.status;
  const left = [...a.supportedConnectors].sort();
  const right = [...b.supportedConnectors].sort();
  return a.source === b.source && left.length === right.length && left.every((c, i) => c === right[i]);
}

/**
 * Latest availability observation for a station (ARCHITECTURE §39). A state other than UNKNOWN
 * is an observation claim: it needs provenance with `observedAt` and a FRESH or STALE freshness.
 * Expired or otherwise unusable observations are represented as state UNKNOWN.
 */
export const chargingAvailabilitySchema = z
  .object({
    state: availabilityStateSchema,
    availableCount: z.number().int().nonnegative().nullable(),
    totalCount: z.number().int().nonnegative().nullable(),
    freshness: freshnessStateSchema,
    provenance: strictProvenanceSchema.nullable(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    const observedFreshness: string[] = [FreshnessStateEnum.FRESH, FreshnessStateEnum.STALE, FreshnessStateEnum.EXPIRED];
    if (observedFreshness.includes(a.freshness) && a.provenance === null) {
      issue('provenance', `${a.freshness} availability requires provenance`);
    }
    if (a.state === AvailabilityStateEnum.UNKNOWN) {
      if (a.availableCount !== null) issue('availableCount', 'an UNKNOWN state has no available count');
      return;
    }
    if (a.provenance === null) issue('provenance', `availability ${a.state} requires provenance`);
    else if (a.provenance.observedAt == null) issue('provenance', `availability ${a.state} requires provenance.observedAt`);
    if (a.freshness !== FreshnessStateEnum.FRESH && a.freshness !== FreshnessStateEnum.STALE) {
      issue('freshness', `availability ${a.state} must be FRESH or STALE; a ${a.freshness} observation is state UNKNOWN`);
    }
    if (a.availableCount !== null && a.totalCount !== null && a.availableCount > a.totalCount) {
      issue('availableCount', 'availableCount exceeds totalCount');
    }
    if (a.state === AvailabilityStateEnum.AVAILABLE && a.availableCount === 0) {
      issue('availableCount', 'an AVAILABLE station cannot report zero available connectors');
    }
    if (a.state !== AvailabilityStateEnum.AVAILABLE && a.availableCount !== null && a.availableCount > 0) {
      issue('availableCount', `a ${a.state} station cannot report available connectors`);
    }
  });
export type ChargingAvailability = z.infer<typeof chargingAvailabilitySchema>;

/** A known tariff. Unknown tariff is `null` on the station, never 0. */
export const tariffSchema = z
  .object({
    perKwh: z.number().finite().nonnegative(),
    currency: currencyCodeSchema,
  })
  .strict();
export type Tariff = z.infer<typeof tariffSchema>;

/** An estimated amount of money in an explicit currency. */
export const moneyEstimateSchema = z
  .object({
    amount: nonNegativeEstimateSchema,
    currency: currencyCodeSchema,
  })
  .strict();
export type MoneyEstimate = z.infer<typeof moneyEstimateSchema>;

/** Station facts shared by stops and candidates. */
const chargingStationFields = {
  stationId: z.string().uuid(),
  stationName: z.string().min(1),
  networkName: z.string().min(1),
  location: strictGeoPointSchema,
  /** Position of the station's access point along the route. */
  routeDistanceMeters: z.number().finite().nonnegative(),
  detourDistanceMeters: z.number().finite().nonnegative(),
  detourDurationSeconds: z.number().finite().nonnegative().nullable(),
  /** Connector types the station reports. Empty = no connector facts known. */
  stationConnectorTypes: z.array(connectorTypeSchema).refine(uniqueConnectors, 'duplicate connector'),
  stationPowerKw: z.number().positive().nullable(),
  tariff: tariffSchema.nullable(),
  availability: chargingAvailabilitySchema,
  bookingCapability: bookingCapabilitySchema,
  /**
   * Reachability from the energy result. `arrivalMarginPercent` = estimated arrival SOC minus the
   * policy minimum arrival SOC, in percentage points (checked against the plan's policy).
   */
  reachability: z
    .object({
      reachableWithReserve: z.literal(true),
      arrivalMarginPercent: z.number().finite().nonnegative(),
    })
    .strict(),
  /** Estimated SOC on arrival at the station; reachability is derived from it. */
  arrivalSocPercent: socEstimateSchema,
  rankingReasons: z.array(z.string().regex(/^[A-Z][A-Z0-9_]*$/)),
  provenance: strictProvenanceSchema,
};

/** A recommended stop. Requires known vehicle compatibility; never a geographic-only pick. */
export const chargingStopSchema = z
  .object({
    ...chargingStationFields,
    /** Charge time is computed from station power, so a stop's power must be known. */
    stationPowerKw: z.number().positive(),
    compatibility: z.literal('COMPATIBLE'),
    connectorType: connectorTypeSchema,
    /** Order of this stop along the route, 1..n. */
    sequence: z.number().int().min(1),
    departureSocPercent: z.number().min(0).max(100),
    /**
     * Time to charge from the arrival SOC to `departureSocPercent`. While `effectivePowerKw` is null
     * (the vehicle's charge limit is unknown), `lower` is the physical minimum at the station's full
     * power, `value` is a model estimate that assumes the vehicle accepts the station's power, and
     * `upper` is null because the real time has no known upper bound. `value` is never a guarantee.
     */
    estimatedChargeSeconds: positiveEstimateSchema,
    /** null when the vehicle's charge limit is unknown. Never above the station's power. */
    effectivePowerKw: positiveEstimateSchema.nullable(),
    /** Only when the tariff is a known fact; null = UNKNOWN cost, never 0. Same currency as the tariff. */
    estimatedCost: moneyEstimateSchema.nullable(),
  })
  .strict()
  .superRefine((s, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (!s.stationConnectorTypes.includes(s.connectorType)) {
      issue('connectorType', 'stop connector must be one the station reports');
    }
    if (s.departureSocPercent <= s.arrivalSocPercent.value) {
      issue('departureSocPercent', 'departure SOC must be above the arrival SOC');
    }
    if (s.effectivePowerKw !== null && (s.effectivePowerKw.upper ?? s.effectivePowerKw.value) > s.stationPowerKw) {
      issue('effectivePowerKw', 'effective power cannot exceed the station power');
    }
    if (s.estimatedCost !== null) {
      if (s.tariff === null) issue('estimatedCost', 'a cost estimate requires a known tariff');
      else if (s.tariff.currency !== s.estimatedCost.currency) {
        issue('estimatedCost', 'cost currency must match the tariff currency');
      }
    }
  });
export type ChargingStop = z.infer<typeof chargingStopSchema>;

/**
 * A station listed while vehicle compatibility is unknown. It is not a recommendation, has no
 * selected connector and no charge-time or cost estimate (both depend on the connector).
 */
export const chargingCandidateSchema = z
  .object({
    ...chargingStationFields,
    compatibility: z.literal('UNKNOWN'),
  })
  .strict();
export type ChargingCandidate = z.infer<typeof chargingCandidateSchema>;

/**
 * Why stations were excluded (counts), for the planner's explanation. Each station is counted once.
 * Missing data is never counted as incompatibility: a station that reports no connectors is
 * `missingConnectorData`, not `incompatibleConnector`. All zero = the station query succeeded and
 * returned no station to evaluate.
 */
export const chargingRejectionSummarySchema = z
  .object({
    /** The station reports connectors and none is one the vehicle supports (known compatibility only). */
    incompatibleConnector: z.number().int().nonnegative(),
    /** The station cannot be reached with the minimum arrival SOC before the reserve is breached. */
    unreachableWithReserve: z.number().int().nonnegative(),
    /** The station's power is UNKNOWN, so no charge time can be computed for a stop. */
    missingPowerData: z.number().int().nonnegative(),
    /** The station reports no connectors, so its compatibility cannot be established. */
    missingConnectorData: z.number().int().nonnegative(),
  })
  .strict();
export type ChargingRejectionSummary = z.infer<typeof chargingRejectionSummarySchema>;

const knownCompatibility = vehicleConnectorCompatibilitySchema.options[0];
const unknownCompatibility = vehicleConnectorCompatibilitySchema.options[1];

export const ChargingOutcomeEnum = {
  NOT_REQUIRED: 'NOT_REQUIRED',
  STOPS_PLANNED: 'STOPS_PLANNED',
  NO_COMPATIBLE_REACHABLE_STATION: 'NO_COMPATIBLE_REACHABLE_STATION',
  COMPATIBILITY_UNKNOWN: 'COMPATIBILITY_UNKNOWN',
} as const;
export type ChargingOutcome = (typeof ChargingOutcomeEnum)[keyof typeof ChargingOutcomeEnum];

const duplicateStationIssue = (ids: string[], path: string, ctx: z.RefinementCtx) => {
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: `duplicate station in ${path}` });
  }
};

export const chargingPlanSchema = z
  .discriminatedUnion('outcome', [
    z
      .object({
        outcome: z.literal(ChargingOutcomeEnum.NOT_REQUIRED),
        vehicleCompatibility: vehicleConnectorCompatibilitySchema,
      })
      .strict(),
    z
      .object({
        outcome: z.literal(ChargingOutcomeEnum.STOPS_PLANNED),
        vehicleCompatibility: knownCompatibility,
        stops: z.array(chargingStopSchema).min(1),
        finalArrivalSocPercent: socEstimateSchema,
        rejected: chargingRejectionSummarySchema,
      })
      .strict(),
    z
      .object({
        outcome: z.literal(ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION),
        vehicleCompatibility: knownCompatibility,
        rejected: chargingRejectionSummarySchema,
      })
      .strict(),
    z
      .object({
        outcome: z.literal(ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN),
        vehicleCompatibility: unknownCompatibility,
        candidates: z.array(chargingCandidateSchema),
        rejected: chargingRejectionSummarySchema,
      })
      .strict(),
  ])
  .superRefine((plan, ctx) => {
    if (plan.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN) {
      // Compatibility was never checked, so nothing can have been rejected as incompatible.
      if (plan.rejected.incompatibleConnector !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rejected', 'incompatibleConnector'],
          message: 'unknown vehicle compatibility cannot reject a station as incompatible',
        });
      }
      duplicateStationIssue(
        plan.candidates.map((c) => c.stationId),
        'candidates',
        ctx,
      );
      return;
    }
    if (plan.outcome !== ChargingOutcomeEnum.STOPS_PLANNED) return;
    const supported = plan.vehicleCompatibility.supportedConnectors;
    plan.stops.forEach((stop, i) => {
      if (!supported.includes(stop.connectorType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stops', i, 'connectorType'],
          message: 'stop connector is not supported by the vehicle',
        });
      }
      if (stop.sequence !== i + 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stops', i, 'sequence'], message: 'sequence must be 1..n in route order' });
      }
      if (i > 0 && stop.routeDistanceMeters < plan.stops[i - 1].routeDistanceMeters) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stops', i, 'routeDistanceMeters'],
          message: 'stops must be ordered along the route',
        });
      }
    });
    duplicateStationIssue(
      plan.stops.map((s) => s.stationId),
      'stops',
      ctx,
    );
  });
export type ChargingPlan = z.infer<typeof chargingPlanSchema>;
