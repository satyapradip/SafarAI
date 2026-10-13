import { stationRepository, toStationDto } from '../../repositories/index.js';
import {
  ChargingOutcomeEnum,
  PlanIssueCodeEnum,
  PlanSectionStatusEnum,
  type ChargingStopRecommendation,
  type ConnectorType,
  type RouteWaypoint,
  type VehicleConnectorCompatibility,
} from '@safarai/types';
import {
  InvalidEnergyInputError,
  REGEN_THROTTLE_START_SOC_PERCENT,
  type EnergyInputIssue,
} from '../prediction/range-predictor.js';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

export interface CorridorFinderParams {
  /** Route start; the first step runs from here to `waypoints[0]`. */
  origin: { latitude: number; longitude: number };
  waypoints: RouteWaypoint[];
  /** Net energy of each step in kWh, aligned with `waypoints` (step i ends at waypoint i). Positive = consumed. */
  stepNetEnergyKwh: number[];
  /** Regeneration credited in each step in kWh (>= 0), already subtracted in `stepNetEnergyKwh`. */
  stepRegenerationKwh: number[];
  departureSocPercent: number;
  coordinates?: [number, number][]; // [longitude, latitude] GeoJSON polyline
  usableBatteryCapacityKwh: number;
  /** Minimum SOC that must be kept on every leg, including on arrival at a charging stop. */
  safetyMarginPercent: number;
  /** UNKNOWN never becomes an assumed connector: stations are then listed, not recommended. */
  vehicleCompatibility: VehicleConnectorCompatibility;
}

export interface BmsChargeCalculationParams {
  arrivalSocPercent: number;
  targetSocPercent?: number;
  usableCapacityKwh: number;
  chargerPowerKw: number;
  tariffPerKwh: number;
}

export interface BmsChargeCalculationResult {
  estimatedMinutes: number;
  energyDeliveredKwh: number;
  estimatedCost: number;
}

/**
 * Station facts the planner may rely on. `null` = UNKNOWN. Stations missing power, tariff or
 * connector facts cannot be costed deterministically and are never recommended.
 */
export interface CorridorStation {
  id: string;
  name: string;
  networkName: string;
  latitude: number;
  longitude: number;
  connectorTypes: ConnectorType[];
  maxPowerKw: number | null;
  tariffPerKwh: number | null;
}

type ChargerDataUnavailable = {
  status: typeof PlanSectionStatusEnum.UNAVAILABLE;
  reason: typeof PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE;
};

/** Station fetch result: a failed query is UNAVAILABLE, never an empty station list. */
export type CorridorStationQuery = { status: 'AVAILABLE'; stations: CorridorStation[] } | ChargerDataUnavailable;

/**
 * Why corridor stations were not recommended. Each station is counted once, under the first reason
 * that applies in this order: incompatible connector, unreachable with the reserve, missing power,
 * missing tariff. Missing data never counts as incompatibility.
 */
export interface CorridorRejectionSummary {
  /** The station reports connectors and none is one the vehicle supports. */
  incompatibleConnector: number;
  /** Compatible, but not reachable with the reserve on the leg that last evaluated it. */
  unreachableWithReserve: number;
  /** Compatible and reachable, but its power is UNKNOWN, so no charge time can be computed. */
  missingPowerData: number;
  /**
   * Compatible and reachable with known power, but its tariff is UNKNOWN. Not a safety criterion: the
   * canonical stop allows an unknown tariff (cost null), but the legacy `ChargingStopRecommendation`
   * requires a number, so such a station is not recommended until Step 3.3. Not in the canonical
   * `chargingRejectionSummarySchema`.
   */
  missingTariffData: number;
  /**
   * The station reports no connectors, so its compatibility is UNKNOWN (not incompatible). Not in the
   * canonical `chargingRejectionSummarySchema`.
   */
  missingConnectorData: number;
}

/** A recommended stop: the legacy fields plus where it sits on the route. */
export interface CorridorChargingStop extends ChargingStopRecommendation {
  sequence: number;
  routeDistanceKm: number;
  departureSocPercent: number;
}

/**
 * A reachable station listed while vehicle compatibility is unknown. Not a recommendation. Its power,
 * tariff and connectors may be UNKNOWN (`null` / empty), as the canonical candidate allows.
 */
export interface CorridorChargingCandidate {
  station: CorridorStation;
  routeDistanceKm: number;
  detourDistanceKm: number;
  arrivalSocPercent: number;
}

/**
 * Internal charging-planner result. Outcomes reuse `ChargingOutcomeEnum`; a station-data failure
 * reuses the section status UNAVAILABLE with CHARGER_DATA_UNAVAILABLE. NO_COMPATIBLE_REACHABLE_STATION
 * means no station could be recommended; `rejected` says why (including missing data). The legacy
 * `RoutePlanResponse.chargingStops` array cannot express these distinctions (see `toLegacyStops`).
 */
export type CorridorChargingResult =
  | { outcome: typeof ChargingOutcomeEnum.NOT_REQUIRED }
  | {
      outcome: typeof ChargingOutcomeEnum.STOPS_PLANNED;
      stops: CorridorChargingStop[];
      finalArrivalSocPercent: number;
      rejected: CorridorRejectionSummary;
    }
  | { outcome: typeof ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION; rejected: CorridorRejectionSummary }
  | {
      outcome: typeof ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN;
      candidates: CorridorChargingCandidate[];
      rejected: CorridorRejectionSummary;
    }
  | { outcome: typeof PlanSectionStatusEnum.UNAVAILABLE; reason: typeof PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE };

/** Every result except a station-data failure. */
export type AvailableCorridorChargingResult = Exclude<
  CorridorChargingResult,
  { outcome: typeof PlanSectionStatusEnum.UNAVAILABLE }
>;

/** A point of the route chain [origin, ...waypoints] with its cumulative distance. */
interface RoutePoint {
  latitude: number;
  longitude: number;
  distanceKm: number;
}

/** A route position: step `segment` (0-based) at fraction `t` (0..1) of its length. */
interface RoutePosition {
  segment: number;
  t: number;
}

/** A corridor station projected onto the route. */
interface PositionedStation extends RoutePosition {
  station: CorridorStation;
  routeDistanceKm: number;
  detourKm: number;
  /** The shared connector; null while vehicle compatibility is unknown. */
  connectorType: ConnectorType | null;
}

type RecommendableStation = PositionedStation & {
  station: CorridorStation & { maxPowerKw: number; tariffPerKwh: number };
  connectorType: ConnectorType;
};

/** Start of a leg: route position and SOC there. */
interface Leg extends RoutePosition {
  soc: number;
  /** True after a charging stop: the step energy then comes from a run at a different SOC. */
  afterCharge: boolean;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const isAtOrAfter = (p: RoutePosition, from: RoutePosition) =>
  p.segment > from.segment || (p.segment === from.segment && p.t >= from.t);
const isAfter = (p: RoutePosition, from: RoutePosition) =>
  p.segment > from.segment || (p.segment === from.segment && p.t > from.t);

/**
 * Pure check of every input the charging planner computes with. A non-finite or out-of-range value
 * would turn SOC into NaN, and NaN never compares below the reserve, so a malformed profile would
 * silently read as NOT_REQUIRED. Invalid inputs are rejected instead, never clamped.
 */
export function validateChargingPlannerInputs(params: CorridorFinderParams): EnergyInputIssue[] {
  const issues: EnergyInputIssue[] = [];
  const finite = (field: string, value: unknown): value is number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      issues.push({ field, message: 'must be a finite number' });
      return false;
    }
    return true;
  };
  const within = (field: string, value: unknown, min: number, max: number) => {
    if (finite(field, value) && (value < min || value > max)) {
      issues.push({ field, message: `must be between ${min} and ${max}` });
    }
  };

  within('departureSocPercent', params.departureSocPercent, 0, 100);
  within('safetyMarginPercent', params.safetyMarginPercent, 0, 100);
  if (finite('usableBatteryCapacityKwh', params.usableBatteryCapacityKwh) && params.usableBatteryCapacityKwh <= 0) {
    issues.push({ field: 'usableBatteryCapacityKwh', message: 'must be greater than 0' });
  }
  within('origin.latitude', params.origin?.latitude, -90, 90);
  within('origin.longitude', params.origin?.longitude, -180, 180);

  if (!Array.isArray(params.waypoints)) {
    issues.push({ field: 'waypoints', message: 'must be an array' });
    return issues;
  }
  // No route steps = no energy profile: there is nothing to decide NOT_REQUIRED from.
  if (params.waypoints.length === 0) issues.push({ field: 'waypoints', message: 'must contain at least one step' });
  let previousKm = 0;
  params.waypoints.forEach((wp, i) => {
    within(`waypoints.${i}.latitude`, wp?.latitude, -90, 90);
    within(`waypoints.${i}.longitude`, wp?.longitude, -180, 180);
    if (finite(`waypoints.${i}.distanceFromStartKm`, wp?.distanceFromStartKm)) {
      if (wp.distanceFromStartKm < previousKm) {
        issues.push({ field: `waypoints.${i}.distanceFromStartKm`, message: 'must not decrease along the route' });
      }
      previousKm = wp.distanceFromStartKm;
    }
  });

  // Both per-step arrays are required and must align with the waypoints (step i ends at waypoint i).
  const perStep = (field: string, values: unknown, nonNegative: boolean) => {
    if (!Array.isArray(values)) {
      issues.push({ field, message: 'must be an array' });
      return;
    }
    if (values.length !== params.waypoints.length) {
      issues.push({ field, message: `must align with waypoints (${values.length} values for ${params.waypoints.length} steps)` });
    }
    values.forEach((v, i) => {
      if (finite(`${field}.${i}`, v) && nonNegative && v < 0) {
        issues.push({ field: `${field}.${i}`, message: 'must not be negative' });
      }
    });
  };
  // Net energy may be negative (a descent recovers more than the step consumes); regeneration may not.
  perStep('stepNetEnergyKwh', params.stepNetEnergyKwh, false);
  perStep('stepRegenerationKwh', params.stepRegenerationKwh, true);
  return issues;
}

export class CorridorFinder {
  public static readonly MAX_CORRIDOR_SEARCH_DISTANCE_KM = 25.0;
  public static readonly TARGET_SOC_PERCENT = 80;
  public static readonly BMS_TAPER_FACTOR = 1.35; // 1.35x average slowdown in 60%->80% taper zone
  public static readonly HANDSHAKE_OVERHEAD_MINUTES = 5;

  /**
   * Calculates non-linear BMS charging duration and cost from arrival SOC to target SOC (default 80%).
   * - Bulk phase (arrivalSoc -> 60%): 100% nominal acceptance power.
   * - Taper phase (60% -> 80%): Non-linear current reduction due to cell polarization, averaging 1.35x time penalty.
   * - Connection & handshake overhead: 5 minutes.
   */
  public static calculateBmsChargeTimeAndCost(
    params: BmsChargeCalculationParams
  ): BmsChargeCalculationResult {
    const targetSoc = params.targetSocPercent ?? this.TARGET_SOC_PERCENT;
    const cappedArrivalSoc = Math.max(0, Math.min(params.arrivalSocPercent, targetSoc));
    const effectivePowerKw = Math.max(15, params.chargerPowerKw);

    // 1. Bulk Phase: Arrival SOC up to 60% (or targetSoc, whichever is lower)
    const bulkEndSoc = Math.min(targetSoc, 60);
    const bulkDeltaSoc = Math.max(0, bulkEndSoc - cappedArrivalSoc);
    const bulkEnergyKwh = (bulkDeltaSoc / 100) * params.usableCapacityKwh;
    const bulkHours = bulkEnergyKwh / effectivePowerKw;

    // 2. Taper Phase: From max(arrivalSoc, 60%) up to targetSoc
    const taperStartSoc = Math.max(cappedArrivalSoc, 60);
    const taperDeltaSoc = Math.max(0, targetSoc - taperStartSoc);
    const taperEnergyKwh = (taperDeltaSoc / 100) * params.usableCapacityKwh;
    const taperHours = (taperEnergyKwh / effectivePowerKw) * this.BMS_TAPER_FACTOR;

    const totalEnergyKwh = Math.round((bulkEnergyKwh + taperEnergyKwh) * 100) / 100;
    const rawMinutes = (bulkHours + taperHours) * 60 + this.HANDSHAKE_OVERHEAD_MINUTES;
    const estimatedMinutes = Math.max(15, Math.round(rawMinutes));
    const estimatedCost = Math.round(totalEnergyKwh * params.tariffPerKwh * 100) / 100;

    return {
      estimatedMinutes,
      energyDeliveredKwh: totalEnergyKwh,
      estimatedCost,
    };
  }

  /**
   * Samples a coordinate array down to a manageable size for PostGIS queries.
   */
  private static sampleCoordinates(
    coords: [number, number][],
    maxPoints: number = 60
  ): [number, number][] {
    if (coords.length <= maxPoints) return coords;
    const step = (coords.length - 1) / (maxPoints - 1);
    const result: [number, number][] = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      result.push(coords[Math.round(i * step)]);
    }
    result.push(coords[coords.length - 1]);
    return result;
  }

  /**
   * Whether a caller can obtain recommended stops. Only known vehicle compatibility yields stops; with
   * unknown compatibility the planner returns candidates only, which the legacy route and itinerary
   * responses cannot show. Callers that cannot consume candidates skip the station query entirely
   * rather than run it only to discard the result (or fail on it).
   */
  public static canRecommendStops(compatibility: VehicleConnectorCompatibility): boolean {
    return compatibility.status === 'KNOWN';
  }

  /**
   * Fetches active stations along the corridor (PostGIS ST_DWithin), or all active stations when no
   * polyline is given. A query failure or timeout is UNAVAILABLE: it is never reported as "no
   * stations", and there is no fallback to a different station set.
   */
  public static async fetchCorridorStations(coordinates?: [number, number][]): Promise<CorridorStationQuery> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      let rows;
      if (coordinates && coordinates.length >= 2) {
        const sampled = this.sampleCoordinates(coordinates, 50);
        const lineStringGeoJson = JSON.stringify({ type: 'LineString', coordinates: sampled });
        const bufferMeters = this.MAX_CORRIDOR_SEARCH_DISTANCE_KM * 1000;

        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('PostGIS query timeout')), 1500);
        });
        const hits = await Promise.race([
          stationRepository.findIdsAlongCorridor(lineStringGeoJson, bufferMeters),
          timeout,
        ]);
        rows = await stationRepository.findManyByIds(hits.map((h) => h.id));
      } else {
        rows = await stationRepository.findMany({ status: 'ACTIVE' });
      }

      const stations = rows.map((row) => {
        const dto = toStationDto(row);
        return {
          id: dto.id,
          name: dto.name,
          networkName: dto.networkName,
          latitude: dto.latitude,
          longitude: dto.longitude,
          connectorTypes: dto.connectorTypes,
          maxPowerKw: dto.maxPowerKw,
          tariffPerKwh: dto.tariffPerKwh,
        };
      });
      return { status: 'AVAILABLE', stations };
    } catch {
      return { status: PlanSectionStatusEnum.UNAVAILABLE, reason: PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Plans charging stops along the route from the energy profile.
   *
   * - A station's arrival SOC is the SOC at its own route position (its projection onto the route),
   *   replayed step by step from the per-step energy. It is never floored or borrowed from another point.
   * - A stop must be reachable with the reserve: at or before the first point where SOC would fall
   *   below `safetyMarginPercent`, arriving at or above it. Nothing else is ever selected.
   * - With known vehicle compatibility a shared connector is a hard requirement. With unknown
   *   compatibility reachable stations are only listed as candidates; no connector is assumed.
   * - After a stop, consumption is counted from the station's own position onward.
   * - Among useful stops (see the ranking below) the latest on the route is chosen, power breaking ties.
   * - Invalid inputs throw `InvalidEnergyInputError` (`validateChargingPlannerInputs`); they never
   *   produce NOT_REQUIRED.
   *
   * Accuracy limit (Step 3.3): a station is projected onto the straight line between step endpoints,
   * not onto the road geometry, so on long or winding steps its route position and detour are
   * approximate.
   */
  public static async findChargingStops(params: CorridorFinderParams): Promise<CorridorChargingResult> {
    // Fail closed: a malformed profile is an error, never a NOT_REQUIRED decision.
    const issues = validateChargingPlannerInputs(params);
    if (issues.length > 0) throw new InvalidEnergyInputError(issues);

    const capacityKwh = params.usableBatteryCapacityKwh;
    const reserve = params.safetyMarginPercent;
    const targetSoc = this.TARGET_SOC_PERCENT;
    const steps = params.stepNetEnergyKwh;
    const regeneration = params.stepRegenerationKwh;
    const lastSegment = steps.length - 1;
    const chain = this.buildRouteChain(params);

    /**
     * SOC after the part [from, to] of step `segment`, starting at `soc`. Capped at 100% as the energy
     * model caps it.
     *
     * Interim containment (DEC-049), not a substitute for re-running the energy model from each stop:
     * the step energy comes from the uncharged run, whose regeneration was computed at that run's SOC.
     * After a charge, a descent can lift SOC above the regeneration-throttling threshold, where the
     * model would recover less. So a post-charge step that starts above the threshold gets no
     * regeneration credit at all: its credited regeneration is added back to its net energy, whether
     * that net is negative or still positive (a mild descent). This can only under-estimate SOC. As in
     * the model, the threshold is checked at the start of the step: a step that starts at or below it
     * keeps its full credit. Before any charge the model's own step energy is used unchanged.
     */
    const advance = (soc: number, segment: number, from: number, to: number, afterCharge: boolean) => {
      const withoutCredit = afterCharge && soc > REGEN_THROTTLE_START_SOC_PERCENT;
      const stepEnergyKwh = steps[segment] + (withoutCredit ? regeneration[segment] : 0);
      const energyKwh = stepEnergyKwh * (to - from);
      return Math.min(100, soc - (energyKwh / capacityKwh) * 100);
    };
    /** SOC at `p` (at or after the leg start), replayed step by step from the leg start. */
    const socAt = (leg: Leg, p: RoutePosition): number => {
      let soc = leg.soc;
      for (let k = leg.segment; ; k++) {
        soc = advance(soc, k, k === leg.segment ? leg.t : 0, k === p.segment ? p.t : 1, leg.afterCharge);
        if (k === p.segment) return soc;
      }
    };
    /**
     * First route position at or after the leg start where SOC falls below the reserve, or null. Within
     * a step SOC changes linearly (a falling step never touches the 100% cap), so the crossing point
     * is interpolated exactly from the SOC at the step's ends.
     */
    const firstBreach = (leg: Leg): RoutePosition | null => {
      if (leg.soc < reserve) return { segment: leg.segment, t: leg.t };
      let soc = leg.soc;
      for (let k = leg.segment; k <= lastSegment; k++) {
        const from = k === leg.segment ? leg.t : 0;
        const next = advance(soc, k, from, 1, leg.afterCharge);
        if (next < reserve) return { segment: k, t: from + ((1 - from) * (soc - reserve)) / (soc - next) };
        soc = next;
      }
      return null;
    };

    let leg: Leg = { soc: params.departureSocPercent, segment: 0, t: 0, afterCharge: false };
    if (firstBreach(leg) === null) {
      return { outcome: ChargingOutcomeEnum.NOT_REQUIRED };
    }

    const query = await this.fetchCorridorStations(params.coordinates);
    if (query.status !== 'AVAILABLE') {
      return { outcome: query.status, reason: query.reason };
    }

    const rejected: CorridorRejectionSummary = {
      incompatibleConnector: 0,
      unreachableWithReserve: 0,
      missingPowerData: 0,
      missingTariffData: 0,
      missingConnectorData: 0,
    };
    const compatibility = params.vehicleCompatibility;
    const positioned: PositionedStation[] = [];
    for (const station of query.stations) {
      const position = this.projectOntoRoute(chain, station);
      if (position.detourKm > this.MAX_CORRIDOR_SEARCH_DISTANCE_KM) continue;
      let connectorType: ConnectorType | null = null;
      if (compatibility.status === 'KNOWN') {
        if (station.connectorTypes.length === 0) {
          rejected.missingConnectorData++;
          continue;
        }
        connectorType = compatibility.supportedConnectors.find((c) => station.connectorTypes.includes(c)) ?? null;
        if (connectorType === null) {
          rejected.incompatibleConnector++;
          continue;
        }
      }
      positioned.push({
        station,
        segment: position.segment,
        t: position.t,
        routeDistanceKm: position.routeDistanceKm,
        detourKm: round1(position.detourKm),
        connectorType,
      });
    }

    // Latest reachability verdict per station; stations behind the current leg keep theirs.
    const reachableVerdict = new Map<string, boolean>();
    const used = new Set<string>();
    const reachableInLeg = (current: Leg) => {
      const breach = firstBreach(current);
      const reachable = positioned.filter((c) => {
        if (used.has(c.station.id) || !isAtOrAfter(c, current)) return false;
        const ok = (breach === null || isAtOrAfter(breach, c)) && socAt(current, c) >= reserve;
        reachableVerdict.set(c.station.id, ok);
        return ok;
      });
      return { breach, reachable };
    };
    // Each unselected station once, hard reasons first; missing data is never incompatibility.
    const countRejections = () => {
      for (const c of positioned) {
        if (used.has(c.station.id)) continue;
        const verdict = reachableVerdict.get(c.station.id);
        if (verdict === false) rejected.unreachableWithReserve++;
        else if (verdict === true && c.station.maxPowerKw === null) rejected.missingPowerData++;
        else if (verdict === true && c.station.tariffPerKwh === null) rejected.missingTariffData++;
      }
    };

    if (compatibility.status === 'UNKNOWN') {
      const { reachable } = reachableInLeg(leg);
      countRejections();
      // Candidates carry their UNKNOWN power, tariff and connectors; reachability is the only filter.
      rejected.missingPowerData = 0;
      rejected.missingTariffData = 0;
      return {
        outcome: ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN,
        candidates: reachable
          .sort((a, b) => a.routeDistanceKm - b.routeDistanceKm)
          .map((c) => ({
            station: c.station,
            routeDistanceKm: round1(c.routeDistanceKm),
            detourDistanceKm: c.detourKm,
            arrivalSocPercent: round1(socAt(leg, c)),
          })),
        rejected,
      };
    }

    const isRecommendable = (c: PositionedStation): c is RecommendableStation =>
      c.connectorType !== null && c.station.maxPowerKw !== null && c.station.tariffPerKwh !== null;

    const stops: CorridorChargingStop[] = [];
    for (;;) {
      const { breach, reachable } = reachableInLeg(leg);
      if (breach === null) break;

      const current = leg;
      const legBreach = breach;
      // A stop is useful only if it adds charge (arrival below the target) and, charged to the target,
      // moves the next reserve breach further along the route or removes it. Under the post-charge
      // regeneration containment a small top-up before a descent can lose more credit than it adds.
      const useful = reachable.filter(isRecommendable).filter((c) => {
        if (socAt(current, c) >= targetSoc) return false;
        const nextBreach = firstBreach({ soc: targetSoc, segment: c.segment, t: c.t, afterCharge: true });
        return nextBreach === null || isAfter(nextBreach, legBreach);
      });
      // Ranking: the latest useful stop on the route, then higher power, then shorter detour. Every
      // candidate already lies before the breach and arrives with the reserve, so charging as late as
      // that allows covers the most route per stop; an early high-power station cannot win with a
      // trivial top-up. Power only separates stations at the same route position.
      useful.sort(
        (a, b) =>
          b.routeDistanceKm - a.routeDistanceKm ||
          b.station.maxPowerKw - a.station.maxPowerKw ||
          a.detourKm - b.detourKm
      );
      const chosen = useful[0];
      if (!chosen) {
        countRejections();
        return { outcome: ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION, rejected };
      }

      used.add(chosen.station.id);
      const station = chosen.station;
      const arrivalSoc = round1(socAt(current, chosen));
      const bmsResult = this.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: arrivalSoc,
        targetSocPercent: targetSoc,
        usableCapacityKwh: capacityKwh,
        chargerPowerKw: station.maxPowerKw,
        tariffPerKwh: station.tariffPerKwh,
      });

      stops.push({
        stationId: station.id,
        stationName: station.name,
        networkName: station.networkName,
        latitude: station.latitude,
        longitude: station.longitude,
        detourDistanceKm: chosen.detourKm,
        arrivalSocPercent: arrivalSoc,
        targetSocPercent: targetSoc,
        estimatedChargeMinutes: bmsResult.estimatedMinutes,
        chargerPowerKw: station.maxPowerKw,
        connectorType: chosen.connectorType,
        tariffPerKwh: station.tariffPerKwh,
        estimatedCost: bmsResult.estimatedCost,
        sequence: stops.length + 1,
        routeDistanceKm: round1(chosen.routeDistanceKm),
        departureSocPercent: targetSoc,
      });

      // The next leg starts at the station's own position, charged to the target.
      leg = { soc: targetSoc, segment: chosen.segment, t: chosen.t, afterCharge: true };
    }

    countRejections();
    return {
      outcome: ChargingOutcomeEnum.STOPS_PLANNED,
      stops,
      finalArrivalSocPercent: round1(socAt(leg, { segment: lastSegment, t: 1 })),
      rejected,
    };
  }

  /**
   * Legacy `chargingStops` view. Only STOPS_PLANNED carries recommendations; every other outcome
   * maps to an empty list, so callers handle UNAVAILABLE before calling this (an empty list must
   * never stand for a failed station query).
   */
  public static toLegacyStops(result: AvailableCorridorChargingResult): ChargingStopRecommendation[] {
    if (result.outcome !== ChargingOutcomeEnum.STOPS_PLANNED) return [];
    return result.stops.map((s) => ({
      stationId: s.stationId,
      stationName: s.stationName,
      networkName: s.networkName,
      latitude: s.latitude,
      longitude: s.longitude,
      detourDistanceKm: s.detourDistanceKm,
      arrivalSocPercent: s.arrivalSocPercent,
      targetSocPercent: s.targetSocPercent,
      estimatedChargeMinutes: s.estimatedChargeMinutes,
      chargerPowerKw: s.chargerPowerKw,
      connectorType: s.connectorType,
      tariffPerKwh: s.tariffPerKwh,
      estimatedCost: s.estimatedCost,
    }));
  }

  /** [origin, ...waypoints] with cumulative distance. */
  private static buildRouteChain(params: CorridorFinderParams): RoutePoint[] {
    return [
      { latitude: params.origin.latitude, longitude: params.origin.longitude, distanceKm: 0 },
      ...params.waypoints.map((wp) => ({
        latitude: wp.latitude,
        longitude: wp.longitude,
        distanceKm: wp.distanceFromStartKm,
      })),
    ];
  }

  /**
   * Projects a station onto the nearest segment of the route chain (the straight line between step
   * endpoints). Distance is interpolated linearly within that step.
   */
  private static projectOntoRoute(
    chain: RoutePoint[],
    station: { latitude: number; longitude: number }
  ): RoutePosition & { routeDistanceKm: number; detourKm: number } {
    let best = { segment: 0, t: 0, routeDistanceKm: 0, detourKm: Infinity };
    for (let k = 0; k < chain.length - 1; k++) {
      const a = chain[k];
      const b = chain[k + 1];
      // Local equirectangular frame around `a`; steps are short relative to the Earth's radius.
      const kmPerDegLon = 111.32 * Math.cos((a.latitude * Math.PI) / 180);
      const kmPerDegLat = 110.574;
      const abx = (b.longitude - a.longitude) * kmPerDegLon;
      const aby = (b.latitude - a.latitude) * kmPerDegLat;
      const asx = (station.longitude - a.longitude) * kmPerDegLon;
      const asy = (station.latitude - a.latitude) * kmPerDegLat;
      const lengthSq = abx * abx + aby * aby;
      const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (asx * abx + asy * aby) / lengthSq));
      const detourKm = TopographicSynthesizer.calculateHaversineDistanceKm(
        a.latitude + t * (b.latitude - a.latitude),
        a.longitude + t * (b.longitude - a.longitude),
        station.latitude,
        station.longitude
      );
      if (detourKm < best.detourKm) {
        best = { segment: k, t, routeDistanceKm: a.distanceKm + t * (b.distanceKm - a.distanceKm), detourKm };
      }
    }
    return best;
  }
}
