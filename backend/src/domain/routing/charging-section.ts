import {
  AvailabilityStateEnum,
  ChargingOutcomeEnum,
  FreshnessStateEnum,
  PlanIssueCodeEnum,
  PlanSectionNameEnum,
  PlanSectionStatusEnum,
  chargingAvailabilitySchema,
  chargingPlanSchema,
  type ChargingAvailability,
  type ChargingSection,
  type EnergyAssessment,
  type PlanningPolicy,
  type StationAvailabilityDto,
  type VehicleConnectorCompatibility,
} from '@safarai/types';
import { logger } from '../../middleware/error.middleware.js';
import {
  CorridorFinder,
  type CorridorChargingResult,
  type CorridorFinderParams,
  type CorridorStation,
} from './corridor-finder.js';

/**
 * The canonical charging section (DEC-051) from the deterministic planner's result. Every charging
 * state maps to exactly one section; nothing the planner does not know is filled in:
 * - tariff and cost are null (station tariffs carry no currency), road detour distance and duration
 *   and effective power are null, availability is UNKNOWN unless a FRESH or STALE observation supports
 *   it; the distance from the route is labelled a geometric estimate (DEC-052);
 * - candidates are never confirmed stops: each carries its connector evidence and the reasons;
 * - SOC values are unrounded, so the reserve checks downstream cannot be hidden by rounding.
 */

/** Ranking reason codes (`rankingReasons`). Each one is true of every station it is attached to. */
export const ChargingRankingReasonEnum = {
  /**
   * The station's projected route position is reached with the minimum arrival SOC before the reserve
   * would be breached (the access drive from the route is not included, DEC-052).
   */
  REACHABLE_WITH_RESERVE: 'REACHABLE_WITH_RESERVE',
  /** Reports a connector the vehicle supports. */
  CONNECTOR_COMPATIBLE: 'CONNECTOR_COMPATIBLE',
  /** The latest useful stop on the route (more route covered per stop). */
  LATEST_USEFUL_POSITION: 'LATEST_USEFUL_POSITION',
  /** The charge-time estimate assumes the vehicle accepts the station's power (its limit is unknown). */
  CHARGE_TIME_ASSUMES_STATION_POWER: 'CHARGE_TIME_ASSUMES_STATION_POWER',
} as const;

const UNKNOWN_AVAILABILITY: ChargingAvailability = {
  state: AvailabilityStateEnum.UNKNOWN,
  availableCount: null,
  totalCount: null,
  freshness: FreshnessStateEnum.UNKNOWN,
  provenance: null,
};

/**
 * Station availability as the canonical contract allows it. A state other than UNKNOWN is kept only
 * when it is a FRESH or STALE observation that satisfies the contract; otherwise the state is UNKNOWN
 * (the observation's freshness and provenance are kept when valid). AVAILABLE is never assumed.
 */
export function toChargingAvailability(availability: StationAvailabilityDto): ChargingAvailability {
  const observed =
    availability.freshness === FreshnessStateEnum.FRESH || availability.freshness === FreshnessStateEnum.STALE;
  if (observed) {
    const asObserved = chargingAvailabilitySchema.safeParse(availability);
    if (asObserved.success) return asObserved.data;
  }
  const downgraded = chargingAvailabilitySchema.safeParse({
    ...availability,
    state: AvailabilityStateEnum.UNKNOWN,
    availableCount: null,
  });
  return downgraded.success ? downgraded.data : UNKNOWN_AVAILABILITY;
}

const socEstimate = (value: number) => ({ value, lower: null, upper: null });

function stationFields(
  station: CorridorStation,
  position: { routeDistanceKm: number; distanceFromRouteKm: number; arrivalSocPercent: number },
  minimumArrivalSocPercent: number,
  rankingReasons: string[]
) {
  return {
    stationId: station.id,
    stationName: station.name,
    networkName: station.networkName,
    location: { latitude: station.latitude, longitude: station.longitude },
    routeDistanceMeters: Math.round(position.routeDistanceKm * 1000),
    // A geometric estimate (straight line to the route geometry), never presented as a detour.
    distanceFromRouteMeters: Math.round(position.distanceFromRouteKm * 1000),
    // No road detour is computed: distance and duration are UNKNOWN (null), never 0 (DEC-052).
    detourDistanceMeters: null,
    detourDurationSeconds: null,
    stationConnectorTypes: station.connectorTypes,
    stationPowerKw: station.maxPowerKw,
    tariff: null,
    availability: toChargingAvailability(station.availability),
    bookingCapability: station.bookingCapability,
    reachability: {
      reachableWithReserve: true as const,
      arrivalMarginPercent: position.arrivalSocPercent - minimumArrivalSocPercent,
    },
    arrivalSocPercent: socEstimate(position.arrivalSocPercent),
    rankingReasons,
    provenance: station.provenance,
  };
}

type PlannerOutcome = Exclude<CorridorChargingResult, { outcome: typeof PlanSectionStatusEnum.FAILED }>;

/** The canonical charging plan for a planner outcome (unvalidated; see `planChargingSection`). */
export function toChargingPlan(
  result: PlannerOutcome,
  policy: PlanningPolicy,
  vehicleCompatibility: VehicleConnectorCompatibility
): unknown {
  const minimum = policy.minimumArrivalSocPercent.value;
  switch (result.outcome) {
    case ChargingOutcomeEnum.NOT_REQUIRED:
      return { outcome: result.outcome, vehicleCompatibility };
    case ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION:
      return { outcome: result.outcome, vehicleCompatibility, rejected: result.rejected };
    case ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN:
      return {
        outcome: result.outcome,
        vehicleCompatibility,
        candidates: result.candidates.map((c) => ({
          ...stationFields(c.station, c, minimum, [ChargingRankingReasonEnum.REACHABLE_WITH_RESERVE]),
          // Never a confirmed stop: suitability as a stop is not established (DEC-052).
          compatibility: 'UNKNOWN',
          connectorEvidence: c.connectorEvidence,
          stopEligibility: { confirmed: false, reasons: c.reasons },
        })),
        rejected: result.rejected,
      };
    case ChargingOutcomeEnum.STOPS_PLANNED:
      return {
        outcome: result.outcome,
        vehicleCompatibility,
        stops: result.stops.map((stop) => ({
          ...stationFields(stop.station, stop, minimum, [
            ChargingRankingReasonEnum.REACHABLE_WITH_RESERVE,
            ChargingRankingReasonEnum.CONNECTOR_COMPATIBLE,
            ChargingRankingReasonEnum.LATEST_USEFUL_POSITION,
            ChargingRankingReasonEnum.CHARGE_TIME_ASSUMES_STATION_POWER,
          ]),
          stationPowerKw: stop.station.maxPowerKw,
          compatibility: 'COMPATIBLE',
          connectorType: stop.connectorType,
          sequence: stop.sequence,
          departureSocPercent: stop.departureSocPercent,
          // The vehicle's charge limit is unknown: the physical minimum is the only bound, and the
          // estimate assumes full station power (upper bound unknown, effective power unknown).
          estimatedChargeSeconds: {
            value: stop.chargeTime.estimatedSeconds,
            lower: stop.chargeTime.minimumSeconds,
            upper: null,
          },
          effectivePowerKw: null,
          estimatedCost: null,
        })),
        finalArrivalSocPercent: socEstimate(result.finalArrivalSocPercent),
        rejected: result.rejected,
      };
  }
}

/** Charging for a non-EV trip. */
export function chargingSectionNotApplicable(): ChargingSection {
  return { status: PlanSectionStatusEnum.NOT_APPLICABLE, reason: { code: PlanIssueCodeEnum.NON_EV_MODE } };
}

export interface ChargingSectionInput {
  energyAssessment: EnergyAssessment;
  policy: PlanningPolicy;
  vehicleCompatibility: VehicleConnectorCompatibility;
  /** Route and energy profile; the reserve, target and compatibility come from the fields above. */
  planner: Omit<CorridorFinderParams, 'safetyMarginPercent' | 'chargingTargetSocPercent' | 'vehicleCompatibility'>;
  now?: Date;
}

/**
 * Plans charging for an EV trip and returns the canonical section. Never throws for missing or failed
 * charger data, so the route and energy results are always kept:
 * - energy cannot decide (terrain not modelled): UNAVAILABLE / DEPENDENCY_UNAVAILABLE on ENERGY, with no
 *   station query and never NOT_REQUIRED;
 * - the station query was attempted and failed: FAILED / CHARGER_DATA_UNAVAILABLE (retryable);
 * - the energy assessment and the planner disagree on a reserve breach, or the plan breaks the contract:
 *   FAILED / ENGINE_ERROR (a defect, logged);
 * - otherwise READY with the planner's outcome.
 * Invalid planner inputs still throw `InvalidEnergyInputError`.
 */
export async function planChargingSection(input: ChargingSectionInput): Promise<ChargingSection> {
  const { energyAssessment, policy, vehicleCompatibility } = input;
  if (energyAssessment.chargingRequirement === 'UNKNOWN') {
    return {
      status: PlanSectionStatusEnum.UNAVAILABLE,
      reason: {
        code: PlanIssueCodeEnum.DEPENDENCY_UNAVAILABLE,
        message: 'Terrain is not modelled, so the energy estimate cannot decide whether charging is needed',
        dependsOn: PlanSectionNameEnum.ENERGY,
      },
    };
  }

  const result = await CorridorFinder.findChargingStops({
    ...input.planner,
    safetyMarginPercent: policy.minimumArrivalSocPercent.value,
    chargingTargetSocPercent: policy.chargingTargetSocPercent.value,
    vehicleCompatibility,
  });
  if (result.outcome === PlanSectionStatusEnum.FAILED) {
    return {
      status: PlanSectionStatusEnum.FAILED,
      error: { code: result.code, message: 'Charging station data could not be retrieved', retryable: true },
    };
  }

  const plannerNotRequired = result.outcome === ChargingOutcomeEnum.NOT_REQUIRED;
  if (plannerNotRequired !== (energyAssessment.chargingRequirement === 'NOT_REQUIRED')) {
    logger.error(
      { assessment: energyAssessment.chargingRequirement, planner: result.outcome },
      'Energy assessment and charging planner disagree on the reserve breach'
    );
    return engineError('The energy assessment and the charging planner disagree on the reserve breach');
  }

  const plan = chargingPlanSchema.safeParse(toChargingPlan(result, policy, vehicleCompatibility));
  if (!plan.success) {
    logger.error({ issues: plan.error.issues }, 'Charging plan failed contract validation');
    return engineError('The charging plan failed contract validation');
  }
  return { status: PlanSectionStatusEnum.READY, data: plan.data, completedAt: (input.now ?? new Date()).toISOString() };
}

function engineError(message: string): ChargingSection {
  return { status: PlanSectionStatusEnum.FAILED, error: { code: PlanIssueCodeEnum.ENGINE_ERROR, message, retryable: false } };
}
