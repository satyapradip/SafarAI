import { z } from 'zod';
import {
  AvailabilityStateEnum,
  FreshnessStateEnum,
  boundedRequestList,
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
 * - Stations that cannot be confirmed as stops (unknown or unverified connectors, unverified access,
 *   an ambiguous or estimated route position, an incomplete plan) may be listed as candidates; a
 *   candidate is never a stop, carries no selected connector and states why (DEC-052).
 * - Unknown tariff, availability and booking capability stay unknown.
 * - Money always carries an explicit ISO 4217 currency; none is assumed.
 */

const uniqueConnectors = (list: ConnectorType[]) => new Set(list).size === list.length;

/**
 * The connector types a vehicle supports, as supplied explicitly (DEC-052). Exact enum values only (no
 * case folding), at least one, no duplicates: invalid input is rejected, never normalized away. An
 * absent list means compatibility is UNKNOWN; it is never derived from a preferred connector.
 */
export const supportedConnectorsSchema = boundedRequestList(z.array(connectorTypeSchema).min(1)).refine(
  uniqueConnectors,
  'duplicate connector'
);

export const vehicleConnectorCompatibilitySchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('KNOWN'),
      supportedConnectors: supportedConnectorsSchema,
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
  /**
   * Distance along the route (provider road distance) of the station's projected point on the route
   * geometry. When the route position could only be estimated, the candidate says so
   * (`ROUTE_POSITION_ESTIMATED`).
   */
  routeDistanceMeters: z.number().finite().nonnegative(),
  /**
   * Straight-line distance from the station to its projected point on the route geometry: a geometric
   * estimate, not a road detour (the road distance is at least this, and may be much longer).
   */
  distanceFromRouteMeters: z.number().finite().nonnegative(),
  /** Road detour to the station and back. null = UNKNOWN (no road detour is computed); never 0 as a stand-in. */
  detourDistanceMeters: z.number().finite().nonnegative().nullable(),
  detourDurationSeconds: z.number().finite().nonnegative().nullable(),
  /** Connector types the station reports. Empty = no connector facts known. */
  stationConnectorTypes: z.array(connectorTypeSchema).refine(uniqueConnectors, 'duplicate connector'),
  stationPowerKw: z.number().positive().nullable(),
  tariff: tariffSchema.nullable(),
  availability: chargingAvailabilitySchema,
  bookingCapability: bookingCapabilitySchema,
  /**
   * Reachability from the energy result, at the station's projected point on the route: the access
   * drive from the route to the station is not included (DEC-052). `arrivalMarginPercent` = estimated
   * arrival SOC minus the policy minimum arrival SOC, in percentage points (checked against the
   * plan's policy).
   */
  reachability: z
    .object({
      reachableWithReserve: z.literal(true),
      arrivalMarginPercent: z.number().finite().nonnegative(),
    })
    .strict(),
  /** Estimated SOC on arrival at the station's projected route point (access drive excluded). */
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

/** What is known about a candidate's connectors (DEC-052). Never a statement of stop eligibility. */
export const CandidateConnectorEvidenceEnum = {
  /** A verified station connector is one the vehicle supports. Not a confirmed stop on its own. */
  VERIFIED_MATCH: 'VERIFIED_MATCH',
  /** The station reports connectors, but no verified connector fact establishes compatibility. */
  UNVERIFIED: 'UNVERIFIED',
  /** The station reports no connectors. */
  NO_CONNECTOR_DATA: 'NO_CONNECTOR_DATA',
  /** The vehicle's supported connectors are unknown. */
  VEHICLE_CONNECTORS_UNKNOWN: 'VEHICLE_CONNECTORS_UNKNOWN',
} as const;
export type CandidateConnectorEvidence = (typeof CandidateConnectorEvidenceEnum)[keyof typeof CandidateConnectorEvidenceEnum];

/** Why a candidate is not a confirmed charging stop (DEC-052). */
export const CandidateUnconfirmedReasonEnum = {
  VEHICLE_CONNECTORS_UNKNOWN: 'VEHICLE_CONNECTORS_UNKNOWN',
  CONNECTOR_DATA_UNVERIFIED: 'CONNECTOR_DATA_UNVERIFIED',
  /** No verified access route from the route to the station (straight-line distance is only a lower bound). */
  ACCESS_ROUTE_UNVERIFIED: 'ACCESS_ROUTE_UNVERIFIED',
  /** The station projects onto more than one part of the route (a loop or out-and-back). */
  ROUTE_POSITION_AMBIGUOUS: 'ROUTE_POSITION_AMBIGUOUS',
  /** The route steps do not align with the route geometry, so the route position is an estimate. */
  ROUTE_POSITION_ESTIMATED: 'ROUTE_POSITION_ESTIMATED',
  /** The station would qualify, but no complete chain of confirmed stops reaches the destination. */
  PLAN_INCOMPLETE: 'PLAN_INCOMPLETE',
} as const;
export type CandidateUnconfirmedReason = (typeof CandidateUnconfirmedReasonEnum)[keyof typeof CandidateUnconfirmedReasonEnum];

/** Reasons that do not concern connectors: the only ones a VERIFIED_MATCH candidate may have. */
const NON_CONNECTOR_REASONS: readonly CandidateUnconfirmedReason[] = [
  CandidateUnconfirmedReasonEnum.ACCESS_ROUTE_UNVERIFIED,
  CandidateUnconfirmedReasonEnum.ROUTE_POSITION_AMBIGUOUS,
  CandidateUnconfirmedReasonEnum.ROUTE_POSITION_ESTIMATED,
  CandidateUnconfirmedReasonEnum.PLAN_INCOMPLETE,
];

/**
 * A reachable station that is NOT a confirmed charging stop. `compatibility` is always UNKNOWN: it
 * states that the station's suitability as a stop is not established, whatever `connectorEvidence`
 * says. `stopEligibility.confirmed` is always false and `reasons` says why (at least one). A candidate
 * has no selected connector and no charge-time or cost estimate.
 */
export const chargingCandidateSchema = z
  .object({
    ...chargingStationFields,
    compatibility: z.literal('UNKNOWN'),
    connectorEvidence: z.nativeEnum(CandidateConnectorEvidenceEnum),
    stopEligibility: z
      .object({
        confirmed: z.literal(false),
        reasons: z
          .array(z.nativeEnum(CandidateUnconfirmedReasonEnum))
          .min(1)
          .refine((r) => new Set(r).size === r.length, 'duplicate reason'),
      })
      .strict(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stopEligibility', 'reasons'], message });
    const reasons = c.stopEligibility.reasons;
    const has = (r: CandidateUnconfirmedReason) => reasons.includes(r);
    const vehicleUnknown = c.connectorEvidence === CandidateConnectorEvidenceEnum.VEHICLE_CONNECTORS_UNKNOWN;
    if (vehicleUnknown !== has(CandidateUnconfirmedReasonEnum.VEHICLE_CONNECTORS_UNKNOWN)) {
      issue('VEHICLE_CONNECTORS_UNKNOWN is a reason exactly when the vehicle connectors are unknown');
    }
    const connectorUnverified =
      c.connectorEvidence === CandidateConnectorEvidenceEnum.UNVERIFIED ||
      c.connectorEvidence === CandidateConnectorEvidenceEnum.NO_CONNECTOR_DATA;
    if (connectorUnverified !== has(CandidateUnconfirmedReasonEnum.CONNECTOR_DATA_UNVERIFIED)) {
      issue('CONNECTOR_DATA_UNVERIFIED is a reason exactly when the station connector data is unverified or missing');
    }
    if (c.connectorEvidence === CandidateConnectorEvidenceEnum.VERIFIED_MATCH && !reasons.every((r) => NON_CONNECTOR_REASONS.includes(r))) {
      issue('a VERIFIED_MATCH candidate is unconfirmed only for access, route-position or plan reasons');
    }
  });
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
    /**
     * No verified connector fact establishes the station's compatibility: it reports no connectors, or
     * its connector data is unverified (DEC-052). Never counted as incompatibility.
     */
    missingConnectorData: z.number().int().nonnegative(),
  })
  .strict();
export type ChargingRejectionSummary = z.infer<typeof chargingRejectionSummarySchema>;

const knownCompatibility = vehicleConnectorCompatibilitySchema.options[0];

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
    /**
     * No charging stop could be confirmed (DEC-052): the vehicle's connectors are unknown, or (with
     * known vehicle connectors) no complete chain of confirmed stops exists while reachable stations
     * remain unconfirmed. `candidates` lists those stations; none is a confirmed stop.
     */
    z
      .object({
        outcome: z.literal(ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN),
        vehicleCompatibility: vehicleConnectorCompatibilitySchema,
        candidates: z.array(chargingCandidateSchema),
        rejected: chargingRejectionSummarySchema,
      })
      .strict(),
  ])
  .superRefine((plan, ctx) => {
    if (plan.outcome === ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN) {
      const vehicleUnknown = plan.vehicleCompatibility.status === 'UNKNOWN';
      // With unknown vehicle connectors compatibility was never checked: nothing is incompatible.
      if (vehicleUnknown && plan.rejected.incompatibleConnector !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rejected', 'incompatibleConnector'],
          message: 'unknown vehicle compatibility cannot reject a station as incompatible',
        });
      }
      plan.candidates.forEach((c, i) => {
        const evidenceUnknown = c.connectorEvidence === CandidateConnectorEvidenceEnum.VEHICLE_CONNECTORS_UNKNOWN;
        if (vehicleUnknown !== evidenceUnknown) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['candidates', i, 'connectorEvidence'],
            message: 'candidate connector evidence must match the vehicle compatibility',
          });
        }
      });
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
