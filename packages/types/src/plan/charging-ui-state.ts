import type { AvailabilityState, DataSourceType } from '../enums.js';
import type { Provenance } from '../provenance/index.js';
import { chargingConsistencyIssues, type EnergyAssessment } from '../route/index.js';
import {
  CandidateConnectorEvidenceEnum,
  CandidateUnconfirmedReasonEnum,
  ChargingOutcomeEnum,
  type CandidateConnectorEvidence,
  type CandidateUnconfirmedReason,
  type ChargingAvailability,
  type ChargingCandidate,
  type ChargingRejectionSummary,
  type ChargingStop,
  type MoneyEstimate,
  type Tariff,
} from './charging.js';
import type { Estimate } from './energy.js';
import { PlanIssueCodeEnum, PlanSectionStatusEnum, type PlanIssueCode, type PlanSectionName } from './status.js';
import { chargingSectionSchema, type ChargingSection, type PlanningPolicy } from './trip-plan.js';

/**
 * Charging UI state (B5, DEC-054): a pure view of the canonical charging section (DEC-051) for the
 * planner and itinerary pages. It never creates charging facts: stops and candidates are passed
 * through unchanged, the state comes from the section only (never from the legacy `chargingStops`
 * list), and anything inconsistent is INVALID rather than a plausible state.
 *
 * - A REQUIRED charging need without a recommended stop always sets `requiredWithoutStop`, whatever
 *   the arrival SOC.
 * - A candidate is never a stop (DEC-052).
 * - FAILED / CHARGER_DATA_UNAVAILABLE is the "live charger data unavailable" state; UNAVAILABLE /
 *   DEPENDENCY_UNAVAILABLE is NEED_UNDETERMINED (the charging need could not be decided).
 * - When the energy inputs behind the result are not authoritative (`vehicleInputsConfirmed: false`,
 *   e.g. the trip-page itinerary, which uses assumed consumption and driving conditions), the state is
 *   VEHICLE_INPUTS_UNCONFIRMED: no stops, candidates or REQUIRED verdict are exposed.
 */

/** User-facing charging copy. PAGES §7.7 strings are reproduced exactly. */
export const CHARGING_UI_COPY = {
  /** PAGES §7.7 "No charger". */
  noCompatibleCharger: 'No compatible charger was found within the configured corridor.',
  /** PAGES §7.7 "Unknown availability". */
  availabilityUnknown: "Availability isn't currently reported by the source.",
  /** PAGES §7.7 "Provider outage", first sentence only: no saved station data is offered here (B5 decision 2). */
  chargerDataUnavailable: 'Live charger data is temporarily unavailable.',
  requiredWithoutStop: 'Charging is needed to arrive above your minimum reserve, but no charging stop is recommended.',
  needUndetermined: "Whether charging is needed couldn't be determined for this route.",
  compatibilityUnknownVehicle:
    "Your vehicle's connectors aren't known, so no charging stop can be confirmed. Enter the connectors your vehicle supports.",
  compatibilityUnverifiedStations: "Station connector data isn't verified, so no charging stop can be confirmed.",
  engineError: "Charging couldn't be calculated for this route.",
  invalid: "The charging result couldn't be verified, so it isn't shown.",
  vehicleInputsUnconfirmed:
    "Charging can't be confirmed for this itinerary: it uses assumed vehicle consumption and driving conditions. Plan the route in the Route Planner with your vehicle to see charging.",
  candidateHeading: 'Candidate, not a confirmed stop',
  detourUnknown: 'Road detour unknown',
} as const;

export const ChargingUiKindEnum = {
  NOT_APPLICABLE: 'NOT_APPLICABLE',
  NOT_REQUIRED: 'NOT_REQUIRED',
  STOPS_PLANNED: 'STOPS_PLANNED',
  NO_COMPATIBLE_STATION: 'NO_COMPATIBLE_STATION',
  COMPATIBILITY_UNKNOWN: 'COMPATIBILITY_UNKNOWN',
  CHARGER_DATA_UNAVAILABLE: 'CHARGER_DATA_UNAVAILABLE',
  NEED_UNDETERMINED: 'NEED_UNDETERMINED',
  ENGINE_ERROR: 'ENGINE_ERROR',
  VEHICLE_INPUTS_UNCONFIRMED: 'VEHICLE_INPUTS_UNCONFIRMED',
  INVALID: 'INVALID',
} as const;
export type ChargingUiKind = (typeof ChargingUiKindEnum)[keyof typeof ChargingUiKindEnum];

type UiFlags = {
  /** Charging is REQUIRED and no recommended stop exists: always warn, whatever the arrival SOC. */
  requiredWithoutStop: boolean;
  /** The section is STALE (data-bearing states only). */
  stale: boolean;
};

export type ChargingUiState = UiFlags &
  (
    | { kind: typeof ChargingUiKindEnum.NOT_APPLICABLE }
    | { kind: typeof ChargingUiKindEnum.NOT_REQUIRED }
    | { kind: typeof ChargingUiKindEnum.STOPS_PLANNED; stops: ChargingStop[]; finalArrivalSocPercent: Estimate }
    | { kind: typeof ChargingUiKindEnum.NO_COMPATIBLE_STATION; rejected: ChargingRejectionSummary; message: string }
    | {
        kind: typeof ChargingUiKindEnum.COMPATIBILITY_UNKNOWN;
        candidates: ChargingCandidate[];
        rejected: ChargingRejectionSummary;
        /** Only when the vehicle's connectors are unknown; with known connectors the station data is unverified. */
        promptForConnectors: boolean;
        message: string;
      }
    | {
        kind: typeof ChargingUiKindEnum.CHARGER_DATA_UNAVAILABLE;
        code: PlanIssueCode;
        /** null = the contract does not say (an UNAVAILABLE section carries no retry hint). */
        retryable: boolean | null;
        message: string;
      }
    | { kind: typeof ChargingUiKindEnum.NEED_UNDETERMINED; dependsOn: PlanSectionName | null; message: string }
    | { kind: typeof ChargingUiKindEnum.ENGINE_ERROR; retryable: boolean; message: string }
    | { kind: typeof ChargingUiKindEnum.VEHICLE_INPUTS_UNCONFIRMED; message: string }
    | { kind: typeof ChargingUiKindEnum.INVALID; issues: string[]; message: string }
  );

export interface ChargingUiInput {
  /** The canonical section from the response. Missing (an older backend) is INVALID, never NOT_REQUIRED. */
  charging: ChargingSection | null | undefined;
  /** null only for a non-EV trip; missing is INVALID. */
  energyAssessment: EnergyAssessment | null | undefined;
  /** null only for a non-EV trip; missing is INVALID. */
  planningPolicy: PlanningPolicy | null | undefined;
  /**
   * Whether the vehicle and energy inputs behind the result are authoritative (stored vehicle or
   * user-entered). false = the result was computed from assumed inputs and is not shown (DEC-054).
   */
  vehicleInputsConfirmed: boolean;
}

const CHARGER_DATA_CODES: readonly PlanIssueCode[] = [
  PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE,
  PlanIssueCodeEnum.INVALID_PROVIDER_RESPONSE,
  PlanIssueCodeEnum.PROVIDER_NOT_CONFIGURED,
];

type UiBody = ChargingUiState extends infer S ? (S extends unknown ? Omit<S, keyof UiFlags> : never) : never;

const invalid = (issues: string[]): UiBody => ({ kind: ChargingUiKindEnum.INVALID, issues, message: CHARGING_UI_COPY.invalid });

function deriveBody(input: ChargingUiInput): { body: UiBody; stale: boolean } {
  const { charging, energyAssessment, planningPolicy } = input;
  if (charging == null) return { body: invalid(['charging section is missing']), stale: false };
  if (energyAssessment === undefined || planningPolicy === undefined) {
    return { body: invalid(['energy assessment or planning policy is missing']), stale: false };
  }
  const issues = chargingConsistencyIssues({ charging, energyAssessment, planningPolicy });
  if (issues.length > 0) return { body: invalid(issues), stale: false };
  const section = chargingSectionSchema.parse(charging);

  if (section.status === PlanSectionStatusEnum.NOT_APPLICABLE) {
    return { body: { kind: ChargingUiKindEnum.NOT_APPLICABLE }, stale: false };
  }
  if (!input.vehicleInputsConfirmed) {
    return {
      body: { kind: ChargingUiKindEnum.VEHICLE_INPUTS_UNCONFIRMED, message: CHARGING_UI_COPY.vehicleInputsUnconfirmed },
      stale: false,
    };
  }

  if (section.status === PlanSectionStatusEnum.FAILED) {
    const { code, retryable } = section.error;
    if (code === PlanIssueCodeEnum.ENGINE_ERROR) {
      return { body: { kind: ChargingUiKindEnum.ENGINE_ERROR, retryable, message: CHARGING_UI_COPY.engineError }, stale: false };
    }
    if (CHARGER_DATA_CODES.includes(code)) {
      return {
        body: { kind: ChargingUiKindEnum.CHARGER_DATA_UNAVAILABLE, code, retryable, message: CHARGING_UI_COPY.chargerDataUnavailable },
        stale: false,
      };
    }
    return { body: invalid([`${code} is not a charging failure`]), stale: false };
  }
  if (section.status === PlanSectionStatusEnum.UNAVAILABLE) {
    const { code, dependsOn } = section.reason;
    if (code === PlanIssueCodeEnum.DEPENDENCY_UNAVAILABLE) {
      return {
        body: { kind: ChargingUiKindEnum.NEED_UNDETERMINED, dependsOn, message: CHARGING_UI_COPY.needUndetermined },
        stale: false,
      };
    }
    if (CHARGER_DATA_CODES.includes(code)) {
      return {
        body: {
          kind: ChargingUiKindEnum.CHARGER_DATA_UNAVAILABLE,
          code,
          retryable: null,
          message: CHARGING_UI_COPY.chargerDataUnavailable,
        },
        stale: false,
      };
    }
    return { body: invalid([`${code} is not a charging unavailability reason`]), stale: false };
  }

  const stale = section.status === PlanSectionStatusEnum.STALE;
  const plan = section.data;
  switch (plan.outcome) {
    case ChargingOutcomeEnum.NOT_REQUIRED:
      return { body: { kind: ChargingUiKindEnum.NOT_REQUIRED }, stale };
    case ChargingOutcomeEnum.STOPS_PLANNED:
      return {
        body: { kind: ChargingUiKindEnum.STOPS_PLANNED, stops: plan.stops, finalArrivalSocPercent: plan.finalArrivalSocPercent },
        stale,
      };
    case ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION:
      return {
        body: { kind: ChargingUiKindEnum.NO_COMPATIBLE_STATION, rejected: plan.rejected, message: CHARGING_UI_COPY.noCompatibleCharger },
        stale,
      };
    case ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN: {
      const vehicleUnknown = plan.vehicleCompatibility.status === 'UNKNOWN';
      return {
        body: {
          kind: ChargingUiKindEnum.COMPATIBILITY_UNKNOWN,
          candidates: plan.candidates,
          rejected: plan.rejected,
          promptForConnectors: vehicleUnknown,
          message: vehicleUnknown ? CHARGING_UI_COPY.compatibilityUnknownVehicle : CHARGING_UI_COPY.compatibilityUnverifiedStations,
        },
        stale,
      };
    }
  }
}

/** The charging UI state for a route plan or itinerary response. Pure; never throws for bad input. */
export function deriveChargingUiState(input: ChargingUiInput): ChargingUiState {
  const { body, stale } = deriveBody(input);
  const requiredWithoutStop =
    input.energyAssessment?.chargingRequirement === 'REQUIRED' &&
    body.kind !== ChargingUiKindEnum.STOPS_PLANNED &&
    body.kind !== ChargingUiKindEnum.VEHICLE_INPUTS_UNCONFIRMED;
  return { ...body, requiredWithoutStop, stale } as ChargingUiState;
}

// ---------- Display helpers ----------

const AVAILABILITY_LABELS: Readonly<Record<Exclude<AvailabilityState, 'UNKNOWN'>, string>> = {
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  FAULTED: 'Faulted',
  OFFLINE: 'Offline',
};

export type AvailabilityDisplay =
  | { known: false; text: string }
  | { known: true; state: Exclude<AvailabilityState, 'UNKNOWN'>; text: string; counts: string | null; stale: boolean; observedAt: string };

/** Availability as reported. UNKNOWN (or an observation without a time) is shown as the §7.7 sentence. */
export function availabilityDisplay(a: ChargingAvailability): AvailabilityDisplay {
  const observedAt = a.provenance?.observedAt ?? null;
  if (a.state === 'UNKNOWN' || observedAt === null) return { known: false, text: CHARGING_UI_COPY.availabilityUnknown };
  const counts =
    a.availableCount !== null && a.totalCount !== null
      ? `${a.availableCount} of ${a.totalCount} available`
      : null;
  return { known: true, state: a.state, text: AVAILABILITY_LABELS[a.state], counts, stale: a.freshness === 'STALE', observedAt };
}

export type DataTimeKind = 'OBSERVED' | 'FETCHED';

export interface SourceDisplay {
  sourceName: string;
  sourceType: DataSourceType;
  /** When the source observed the data, or (if it gives no observation time) when it was fetched. */
  time: string;
  timeKind: DataTimeKind;
}

export function sourceDisplay(provenance: Provenance): SourceDisplay {
  const observed = provenance.observedAt ?? null;
  return {
    sourceName: provenance.sourceName,
    sourceType: provenance.sourceType,
    time: observed ?? provenance.fetchedAt,
    timeKind: observed !== null ? 'OBSERVED' : 'FETCHED',
  };
}

/**
 * Data freshness, e.g. "Updated 2 min ago" ("Fetched …" when only the fetch time is known). A
 * different kind of time from a charge-time estimate. null when the time cannot be read.
 */
export function dataAgeDisplay(time: string, now: Date | string, kind: DataTimeKind = 'OBSERVED'): string | null {
  const at = Date.parse(time);
  const ref = typeof now === 'string' ? Date.parse(now) : now.getTime();
  if (Number.isNaN(at) || Number.isNaN(ref)) return null;
  const verb = kind === 'OBSERVED' ? 'Updated' : 'Fetched';
  const minutes = Math.floor((ref - at) / 60_000);
  if (minutes < 1) return `${verb} just now`;
  if (minutes < 60) return `${verb} ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${verb} ${hours} h ago`;
  return `${verb} ${Math.floor(hours / 24)} d ago`;
}

export interface ChargeTimeDisplay {
  /** The model estimate, e.g. "~24 min charging". Never a guarantee. */
  text: string;
  /** The physical minimum at the station's full power, e.g. "at least 20 min"; null when not computed. */
  lowerBound: string | null;
  /** The estimate assumes the vehicle accepts the station's power (its charge limit is unknown). */
  assumesStationPower: boolean;
}

const minutesText = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;

export function chargeTimeDisplay(stop: Pick<ChargingStop, 'estimatedChargeSeconds' | 'effectivePowerKw'>): ChargeTimeDisplay {
  const { value, lower } = stop.estimatedChargeSeconds;
  return {
    text: `~${minutesText(value)} charging`,
    lowerBound: lower !== null ? `at least ${minutesText(lower)}` : null,
    assumesStationPower: stop.effectivePowerKw === null,
  };
}

const formatMoney = (amount: number, currency: string, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);

/** An estimated amount with its ISO 4217 code (never a symbol). null = UNKNOWN; no currency is assumed. */
export function moneyDisplay(money: MoneyEstimate | null, locale = 'en'): string | null {
  return money === null ? null : formatMoney(money.amount.value, money.currency, locale);
}

/** A known tariff per kWh with its ISO 4217 code. null = UNKNOWN. */
export function tariffDisplay(tariff: Tariff | null, locale = 'en'): string | null {
  return tariff === null ? null : `${formatMoney(tariff.perKwh, tariff.currency, locale)}/kWh`;
}

export const CANDIDATE_REASON_LABELS: Readonly<Record<CandidateUnconfirmedReason, string>> = {
  [CandidateUnconfirmedReasonEnum.VEHICLE_CONNECTORS_UNKNOWN]: "Your vehicle's connectors aren't known",
  [CandidateUnconfirmedReasonEnum.CONNECTOR_DATA_UNVERIFIED]: "The station's connector data isn't verified",
  [CandidateUnconfirmedReasonEnum.ACCESS_ROUTE_UNVERIFIED]: 'No verified access route from the route to the station',
  [CandidateUnconfirmedReasonEnum.ROUTE_POSITION_AMBIGUOUS]: 'The station is near more than one part of the route',
  [CandidateUnconfirmedReasonEnum.ROUTE_POSITION_ESTIMATED]: "The station's position along the route is approximate",
  [CandidateUnconfirmedReasonEnum.PLAN_INCOMPLETE]: 'No complete chain of confirmed stops reaches the destination',
};

export const CONNECTOR_EVIDENCE_LABELS: Readonly<Record<CandidateConnectorEvidence, string>> = {
  [CandidateConnectorEvidenceEnum.VERIFIED_MATCH]: 'A verified station connector matches your vehicle',
  [CandidateConnectorEvidenceEnum.UNVERIFIED]: "Station connectors are reported but not verified",
  [CandidateConnectorEvidenceEnum.NO_CONNECTOR_DATA]: 'The station reports no connectors',
  [CandidateConnectorEvidenceEnum.VEHICLE_CONNECTORS_UNKNOWN]: "Your vehicle's connectors aren't known",
};

export const candidateReasonLabels = (candidate: ChargingCandidate): string[] =>
  candidate.stopEligibility.reasons.map((r) => CANDIDATE_REASON_LABELS[r]);

/** The candidate's route position is an estimate (ambiguous or estimated projection). */
export const candidateRoutePositionApproximate = (candidate: ChargingCandidate): boolean =>
  candidate.stopEligibility.reasons.some(
    (r) => r === CandidateUnconfirmedReasonEnum.ROUTE_POSITION_AMBIGUOUS || r === CandidateUnconfirmedReasonEnum.ROUTE_POSITION_ESTIMATED,
  );

const distanceText = (meters: number) => (meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`);

/** Straight-line distance from the route, labelled as such: it is not a road detour. */
export const distanceFromRouteDisplay = (meters: number): string =>
  `${distanceText(meters)} from the route (straight-line, not a road detour)`;

/** Road detour to the station and back. null = UNKNOWN, never 0. */
export const detourDisplay = (meters: number | null): string =>
  meters === null ? CHARGING_UI_COPY.detourUnknown : `${distanceText(meters)} road detour`;
