import { stationRepository, toCorridorStation, type CorridorStationRecord } from '../../repositories/index.js';
import {
  CandidateConnectorEvidenceEnum,
  CandidateUnconfirmedReasonEnum,
  ChargingOutcomeEnum,
  PlanIssueCodeEnum,
  PlanSectionStatusEnum,
  type CandidateConnectorEvidence,
  type CandidateUnconfirmedReason,
  type ChargingRejectionSummary,
  type ConnectorType,
  type RouteWaypoint,
  type VehicleConnectorCompatibility,
} from '@safarai/types';
import {
  InvalidEnergyInputError,
  REGEN_THROTTLE_START_SOC_PERCENT,
  type EnergyInputIssue,
} from '../prediction/range-predictor.js';
import {
  PRODUCTION_CONNECTOR_TRUST,
  stationConnectorVerdict,
  type ConnectorTrustPolicy,
  type StationConnectorVerdict,
} from './connector-compatibility.js';
import {
  alignBoundaries,
  buildPolyline,
  corridorQueryBufferMeters,
  polylineIssues,
  projectOntoPolyline,
  simplifyForQuery,
  type RoutePolyline,
} from './route-geometry.js';

/** Whether a verified access route from the route to the station exists (DEC-052). */
export type StationAccessVerdict = 'VERIFIED' | 'UNVERIFIED';
export type StationAccessVerifier = (
  station: CorridorStation,
  placement: { routeDistanceKm: number; distanceFromRouteKm: number },
) => StationAccessVerdict;
/**
 * Production access verifier: nothing is verified. The straight-line distance from the route is only
 * a lower bound on the road distance, so it never proves a station can be reached.
 */
export const UNVERIFIED_ACCESS: StationAccessVerifier = () => 'UNVERIFIED';

/**
 * Verification inputs. Production uses the defaults (no trusted connector source, no access
 * verification), so every reachable station is a candidate and no stop is confirmed. Tests inject
 * policies to exercise the confirmed-stop path.
 */
export interface PlannerVerification {
  connectorTrust?: ConnectorTrustPolicy;
  accessVerifier?: StationAccessVerifier;
  now?: Date;
}

export interface CorridorFinderParams {
  /** Energy-segment ends, aligned with the per-step arrays (step i ends at waypoint i). */
  waypoints: RouteWaypoint[];
  /** Net energy of each step in kWh, aligned with `waypoints` (step i ends at waypoint i). Positive = consumed. */
  stepNetEnergyKwh: number[];
  /** Regeneration credited in each step in kWh (>= 0), already subtracted in `stepNetEnergyKwh`. */
  stepRegenerationKwh: number[];
  departureSocPercent: number;
  /** The provider route geometry ([longitude, latitude] GeoJSON polyline). Required: never replaced by chords. */
  coordinates: [number, number][];
  usableBatteryCapacityKwh: number;
  /** Minimum SOC that must be kept on every leg, including on arrival at a charging stop (policy minimum arrival SOC). */
  safetyMarginPercent: number;
  /** SOC every stop charges to (policy `chargingTargetSocPercent`). */
  chargingTargetSocPercent: number;
  /** UNKNOWN never becomes an assumed connector: stations are then listed, not recommended. */
  vehicleCompatibility: VehicleConnectorCompatibility;
  verification?: PlannerVerification;
}

export interface ChargeTimeParams {
  arrivalSocPercent: number;
  targetSocPercent: number;
  usableCapacityKwh: number;
  /** The station's maximum power. The vehicle's own charge limit is UNKNOWN. */
  stationPowerKw: number;
}

/**
 * Charge time from the arrival SOC to the target. The vehicle's charge limit is unknown, so neither
 * figure is a guaranteed duration: the real time can be longer by any amount.
 */
export interface ChargeTimeEstimate {
  /** Physical minimum: the added energy at the station's full power, with no taper and no overhead. */
  minimumSeconds: number;
  /** Model estimate: taper above 60% and handshake overhead, assuming the vehicle accepts the station's power. */
  estimatedSeconds: number;
  energyDeliveredKwh: number;
}

/**
 * Station facts the planner may rely on, taken from the station record (`toCorridorStation`).
 * `null` / empty = UNKNOWN. The record's tariff has no currency, so it is not carried (DEC-051).
 */
export type CorridorStation = CorridorStationRecord;

type ChargerDataFailed = {
  status: typeof PlanSectionStatusEnum.FAILED;
  code: typeof PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE;
};

/** Station fetch result: a failed query is FAILED, never an empty station list. */
export type CorridorStationQuery = { status: 'AVAILABLE'; stations: CorridorStation[] } | ChargerDataFailed;

/**
 * Why corridor stations were neither stops nor candidates (the canonical summary). Missing or
 * unverified connector data is never counted as incompatibility.
 */
export type CorridorRejectionSummary = ChargingRejectionSummary;

/** A confirmed stop (DEC-052: vehicle and station connectors verified, access verified, exact route position). */
export interface CorridorChargingStop {
  station: CorridorStation & { maxPowerKw: number };
  connectorType: ConnectorType;
  sequence: number;
  routeDistanceKm: number;
  /** Straight-line distance from the route geometry: a geometric estimate, not a detour. */
  distanceFromRouteKm: number;
  arrivalSocPercent: number;
  departureSocPercent: number;
  chargeTime: ChargeTimeEstimate;
}

/** A reachable station that is not a confirmed stop, with the evidence and the reasons (DEC-052). */
export interface CorridorChargingCandidate {
  station: CorridorStation;
  routeDistanceKm: number;
  /** Straight-line distance from the route geometry: a geometric estimate, not a detour. */
  distanceFromRouteKm: number;
  /** The lowest SOC over every position the station may occupy on the route (conservative). */
  arrivalSocPercent: number;
  connectorEvidence: CandidateConnectorEvidence;
  reasons: CandidateUnconfirmedReason[];
}

/**
 * Internal charging-planner result. Outcomes reuse `ChargingOutcomeEnum`; a failed station query is
 * the section status FAILED with CHARGER_DATA_UNAVAILABLE (DEC-051). Mapped to the canonical charging
 * section by `charging-section.ts`.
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
  | { outcome: typeof PlanSectionStatusEnum.FAILED; code: typeof PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE };

/** A route position: energy step `segment` (0-based) at fraction `t` (0..1) of its length. */
interface RoutePosition {
  segment: number;
  t: number;
}

/** Where a station sits on the route, with its uncertainty made explicit. */
interface StationPlacement {
  /** Reported position (for an ambiguous station: its latest pass; for an estimated one: an interpolation). */
  position: RoutePosition;
  routeDistanceKm: number;
  /** Every position the station may occupy; its arrival SOC is the minimum over them. */
  checkPoints: RoutePosition[];
  /** The latest position it may occupy; it must lie at or before the reserve breach. */
  latest: RoutePosition;
  distanceFromRouteKm: number;
  ambiguous: boolean;
  estimated: boolean;
}

interface PlacedStation extends StationPlacement {
  station: CorridorStation;
  /** null while the vehicle's connectors are unknown. */
  verdict: StationConnectorVerdict | null;
  access: StationAccessVerdict;
}

/** Start of a leg: route position and SOC there. */
interface Leg extends RoutePosition {
  soc: number;
  /** True after a charging stop: the step energy then comes from a run at a different SOC. */
  afterCharge: boolean;
}

const isAtOrAfter = (p: RoutePosition, from: RoutePosition) =>
  p.segment > from.segment || (p.segment === from.segment && p.t >= from.t);
const isAfter = (p: RoutePosition, from: RoutePosition) =>
  p.segment > from.segment || (p.segment === from.segment && p.t > from.t);
const later = (a: RoutePosition, b: RoutePosition) => (isAtOrAfter(a, b) ? a : b);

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
  within('chargingTargetSocPercent', params.chargingTargetSocPercent, 0, 100);
  if (
    Number.isFinite(params.chargingTargetSocPercent) &&
    Number.isFinite(params.safetyMarginPercent) &&
    params.chargingTargetSocPercent <= params.safetyMarginPercent
  ) {
    issues.push({ field: 'chargingTargetSocPercent', message: 'must be above safetyMarginPercent' });
  }
  if (finite('usableBatteryCapacityKwh', params.usableBatteryCapacityKwh) && params.usableBatteryCapacityKwh <= 0) {
    issues.push({ field: 'usableBatteryCapacityKwh', message: 'must be greater than 0' });
  }
  // The route geometry is required and must be within the supported range: never replaced by chords.
  issues.push(...polylineIssues(params.coordinates));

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

/**
 * Maps positions along the route polyline to energy-step positions (DEC-052). Energy-step boundaries
 * that align with the polyline (within 200 m, in route order) are anchors; the route start and end are
 * anchors by definition. Between two consecutive aligned boundaries a position is mapped exactly
 * (geometric fraction within the step, scaled to the step's provider distance). When boundaries are
 * missing in between, the position is only known to lie between the surrounding anchors: it is
 * reported as an interpolation, every position in that span is checked, and the route is marked
 * estimated. Nothing is ever mapped onto a straight chord.
 */
class RouteFrame {
  readonly polyline: RoutePolyline;
  readonly estimated: boolean;
  private readonly cumulativeKm: number[];
  private readonly anchors: { boundary: number; alongMeters: number }[];

  constructor(params: CorridorFinderParams) {
    this.polyline = buildPolyline(params.coordinates);
    const boundaries: [number, number][] = [
      this.polyline.points[0],
      ...params.waypoints.map((wp): [number, number] => [wp.longitude, wp.latitude]),
    ];
    const alignment = alignBoundaries(this.polyline, boundaries);
    this.estimated = !alignment.aligned;
    this.cumulativeKm = [0, ...params.waypoints.map((wp) => wp.distanceFromStartKm)];
    this.anchors = alignment.alongMeters.flatMap((alongMeters, boundary) => (alongMeters === null ? [] : [{ boundary, alongMeters }]));
  }

  /** Energy-step position at a provider route distance (km), within steps [first, last]. */
  private positionAtKm(km: number, first: number, last: number): RoutePosition {
    for (let k = first; k <= last; k++) {
      const start = this.cumulativeKm[k];
      const end = this.cumulativeKm[k + 1];
      if (km <= end || k === last) {
        const length = end - start;
        return { segment: k, t: length > 0 ? Math.min(1, Math.max(0, (km - start) / length)) : 0 };
      }
    }
    return { segment: last, t: 1 };
  }

  /** Placement of one along-polyline position: its reported position, every possible position, the latest. */
  place(alongMeters: number): { position: RoutePosition; routeDistanceKm: number; checkPoints: RoutePosition[]; latest: RoutePosition } {
    const anchors = this.anchors;
    let i = 0;
    while (i < anchors.length - 2 && anchors[i + 1].alongMeters <= alongMeters) i++;
    const a = anchors[i];
    const b = anchors[i + 1];
    const span = b.alongMeters - a.alongMeters;
    const f = span > 0 ? Math.min(1, Math.max(0, (alongMeters - a.alongMeters) / span)) : 0;
    const routeDistanceKm = this.cumulativeKm[a.boundary] + f * (this.cumulativeKm[b.boundary] - this.cumulativeKm[a.boundary]);
    const position = this.positionAtKm(routeDistanceKm, a.boundary, b.boundary - 1);
    if (b.boundary === a.boundary + 1) return { position, routeDistanceKm, checkPoints: [position], latest: position };
    // Unaligned boundaries in between: the station may lie anywhere between the two anchors. SOC is
    // linear within a step, so its minimum over the span is at one of the boundaries in it.
    const checkPoints: RoutePosition[] = [{ segment: a.boundary, t: 0 }];
    for (let k = a.boundary; k < b.boundary; k++) checkPoints.push({ segment: k, t: 1 });
    return { position, routeDistanceKm, checkPoints, latest: { segment: b.boundary - 1, t: 1 } };
  }
}

export class CorridorFinder {
  public static readonly MAX_CORRIDOR_SEARCH_DISTANCE_KM = 25.0;
  public static readonly BMS_TAPER_FACTOR = 1.35; // 1.35x average slowdown above 60% SOC
  public static readonly BMS_TAPER_START_SOC_PERCENT = 60;
  public static readonly HANDSHAKE_OVERHEAD_MINUTES = 5;

  /**
   * Charge time from the arrival SOC to the target SOC at a station of the given power. The vehicle's
   * charge limit is UNKNOWN, so the station's power is used as is (no floor or assumed minimum):
   * - minimum: the added energy at full station power. A vehicle cannot charge faster.
   * - estimate: bulk phase up to 60% at full power, taper phase above 60% with a 1.35x average time
   *   penalty, plus 5 minutes of connection and handshake overhead.
   */
  public static estimateChargeTime(params: ChargeTimeParams): ChargeTimeEstimate {
    const targetSoc = params.targetSocPercent;
    const arrivalSoc = Math.max(0, Math.min(params.arrivalSocPercent, targetSoc));
    const powerKw = params.stationPowerKw;

    // 1. Bulk phase: arrival SOC up to the taper start (or the target, whichever is lower)
    const bulkEndSoc = Math.min(targetSoc, this.BMS_TAPER_START_SOC_PERCENT);
    const bulkEnergyKwh = (Math.max(0, bulkEndSoc - arrivalSoc) / 100) * params.usableCapacityKwh;

    // 2. Taper phase: from max(arrival SOC, taper start) up to the target
    const taperStartSoc = Math.max(arrivalSoc, this.BMS_TAPER_START_SOC_PERCENT);
    const taperEnergyKwh = (Math.max(0, targetSoc - taperStartSoc) / 100) * params.usableCapacityKwh;

    const energyDeliveredKwh = bulkEnergyKwh + taperEnergyKwh;
    const minimumSeconds = (energyDeliveredKwh / powerKw) * 3600;
    const estimatedSeconds =
      ((bulkEnergyKwh + taperEnergyKwh * this.BMS_TAPER_FACTOR) / powerKw) * 3600 + this.HANDSHAKE_OVERHEAD_MINUTES * 60;

    return { minimumSeconds, estimatedSeconds, energyDeliveredKwh };
  }

  /**
   * Fetches active stations near the route (PostGIS ST_DWithin on geography). The query line is the
   * route simplified on the sphere (1 km tolerance) and the buffer covers the requested corridor (25 km for planning) plus the
   * measured simplification deviation plus a 2% margin for PostGIS's ellipsoidal distance (an
   * UNVERIFIED assumption, DEC-052). Stations are then filtered against the FULL route geometry. A
   * query failure or timeout is FAILED (the query was attempted): it is never reported as "no
   * stations", and there is no fallback to a different station set.
   */
  public static async fetchCorridorStations(
    polyline: RoutePolyline,
    discovery?: { radiusKm: number; connectors: ConnectorType[]; limit: number },
  ): Promise<CorridorStationQuery> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const line = simplifyForQuery(polyline);
      const lineStringGeoJson = JSON.stringify({ type: 'LineString', coordinates: line.points });
      const radiusKm = discovery?.radiusKm ?? this.MAX_CORRIDOR_SEARCH_DISTANCE_KM;
      const bufferMeters = corridorQueryBufferMeters(radiusKm * 1000, line);

      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('PostGIS query timeout')), 1500);
      });
      const candidates = discovery
        ? stationRepository.findIdsAlongCorridor(lineStringGeoJson, bufferMeters, discovery)
        : stationRepository.findIdsAlongCorridor(lineStringGeoJson, bufferMeters);
      const hits = await Promise.race([candidates, timeout]);
      const rows = await stationRepository.findManyByIds(hits.map((h) => h.id));
      const now = new Date();
      return { status: 'AVAILABLE', stations: rows.map((row) => toCorridorStation(row, now)) };
    } catch {
      return { status: PlanSectionStatusEnum.FAILED, code: PlanIssueCodeEnum.CHARGER_DATA_UNAVAILABLE };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Plans charging along the route from the energy profile (DEC-049..052).
   *
   * - Stations are projected onto the provider route geometry (spherical, `route-geometry.ts`), never
   *   onto straight chords. A projection onto several passes (loop, out-and-back) is ambiguous; a route
   *   whose steps do not align with its geometry gives estimated positions. Both are evaluated
   *   conservatively (lowest SOC over every possible position, latest position against the breach).
   * - A station's arrival SOC is replayed step by step from the per-step energy, at its route position.
   *   The access drive from the route to the station is not included.
   * - A CONFIRMED stop requires: known vehicle connectors, a COMPATIBLE verdict on verified station
   *   connector data, a VERIFIED access route, an exact (not ambiguous, not estimated) position, known
   *   power, and a complete chain of such stops to the destination within the reserve. Production
   *   verifies neither connector data nor access, so production plans contain candidates only.
   * - Otherwise every station reachable from the start (no charge assumed) is a candidate with its
   *   connector evidence and the reasons it is not confirmed; a partial chain is never emitted.
   * - Invalid inputs throw `InvalidEnergyInputError` (`validateChargingPlannerInputs`); they never
   *   produce NOT_REQUIRED.
   */
  public static async findChargingStops(params: CorridorFinderParams): Promise<CorridorChargingResult> {
    // Fail closed: a malformed profile is an error, never a NOT_REQUIRED decision.
    const issues = validateChargingPlannerInputs(params);
    if (issues.length > 0) throw new InvalidEnergyInputError(issues);

    const capacityKwh = params.usableBatteryCapacityKwh;
    const reserve = params.safetyMarginPercent;
    const targetSoc = params.chargingTargetSocPercent;
    const steps = params.stepNetEnergyKwh;
    const regeneration = params.stepRegenerationKwh;
    const lastSegment = steps.length - 1;
    const trust = params.verification?.connectorTrust ?? PRODUCTION_CONNECTOR_TRUST;
    const accessVerifier = params.verification?.accessVerifier ?? UNVERIFIED_ACCESS;
    const now = params.verification?.now ?? new Date();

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

    const start: Leg = { soc: params.departureSocPercent, segment: 0, t: 0, afterCharge: false };
    if (firstBreach(start) === null) {
      return { outcome: ChargingOutcomeEnum.NOT_REQUIRED };
    }

    const frame = new RouteFrame(params);
    const query = await this.fetchCorridorStations(frame.polyline);
    if (query.status !== 'AVAILABLE') {
      return { outcome: query.status, code: query.code };
    }

    const rejected: CorridorRejectionSummary = {
      incompatibleConnector: 0,
      unreachableWithReserve: 0,
      missingPowerData: 0,
      missingConnectorData: 0,
    };
    const compatibility = params.vehicleCompatibility;
    const placed: PlacedStation[] = [];
    for (const station of query.stations) {
      const projection = projectOntoPolyline(frame.polyline, [station.longitude, station.latitude]);
      // Outside the corridor around the FULL route geometry: not considered.
      if (projection.best.distanceMeters > this.MAX_CORRIDOR_SEARCH_DISTANCE_KM * 1000) continue;
      const passes = projection.passes.map((p) => frame.place(p.alongMeters));
      const latestPass = passes.reduce((a, b) => (isAtOrAfter(b.latest, a.latest) ? b : a));
      const verdict =
        compatibility.status === 'KNOWN' ? stationConnectorVerdict(compatibility.supportedConnectors, station, trust, now) : null;
      if (verdict?.kind === 'INCOMPATIBLE') {
        rejected.incompatibleConnector++;
        continue;
      }
      const distanceFromRouteKm = projection.best.distanceMeters / 1000;
      const placement: StationPlacement = {
        position: latestPass.position,
        routeDistanceKm: latestPass.routeDistanceKm,
        checkPoints: passes.flatMap((p) => p.checkPoints),
        latest: passes.map((p) => p.latest).reduce(later),
        distanceFromRouteKm,
        ambiguous: projection.ambiguous,
        estimated: frame.estimated,
      };
      placed.push({
        station,
        ...placement,
        verdict,
        access: accessVerifier(station, { routeDistanceKm: placement.routeDistanceKm, distanceFromRouteKm }),
      });
    }

    /** Fully eligible for a confirmed stop, except possibly for missing power. */
    const confirmable = (c: PlacedStation) =>
      c.verdict?.kind === 'COMPATIBLE' && c.access === 'VERIFIED' && !c.ambiguous && !c.estimated;

    const chain = this.planConfirmedChain(placed.filter(confirmable), {
      start,
      targetSoc,
      reserve,
      capacityKwh,
      lastSegment,
      socAt,
      firstBreach,
    });
    if (chain) {
      for (const c of placed) {
        if (chain.used.has(c.station.id)) continue;
        if (c.verdict?.kind === 'UNKNOWN') rejected.missingConnectorData++;
        else if (chain.verdicts.get(c.station.id) === false) rejected.unreachableWithReserve++;
        else if (confirmable(c) && c.station.maxPowerKw === null) rejected.missingPowerData++;
      }
      return {
        outcome: ChargingOutcomeEnum.STOPS_PLANNED,
        stops: chain.stops,
        finalArrivalSocPercent: chain.finalArrivalSocPercent,
        rejected,
      };
    }

    // No complete chain of confirmed stops: list every station reachable from the start (no charge
    // assumed, so no arrival SOC depends on a stop that is not shown), with why it is not confirmed.
    const breach = firstBreach(start);
    const candidates: CorridorChargingCandidate[] = [];
    for (const c of placed) {
      const arrival = Math.min(...c.checkPoints.map((p) => socAt(start, p)));
      const reachable = (breach === null || isAtOrAfter(breach, c.latest)) && arrival >= reserve;
      if (!reachable) {
        rejected.unreachableWithReserve++;
        continue;
      }
      const { evidence, reasons } = this.candidateReasons(c);
      if (reasons.length === 0) {
        // Confirmable but with unknown power: no charge time, so neither a stop nor a candidate here.
        if (c.station.maxPowerKw === null) {
          rejected.missingPowerData++;
          continue;
        }
        reasons.push(CandidateUnconfirmedReasonEnum.PLAN_INCOMPLETE);
      }
      candidates.push({
        station: c.station,
        routeDistanceKm: c.routeDistanceKm,
        distanceFromRouteKm: c.distanceFromRouteKm,
        arrivalSocPercent: arrival,
        connectorEvidence: evidence,
        reasons,
      });
    }
    candidates.sort((a, b) => a.routeDistanceKm - b.routeDistanceKm);
    if (candidates.length === 0 && compatibility.status === 'KNOWN') {
      return { outcome: ChargingOutcomeEnum.NO_COMPATIBLE_REACHABLE_STATION, rejected };
    }
    return { outcome: ChargingOutcomeEnum.COMPATIBILITY_UNKNOWN, candidates, rejected };
  }

  /** Connector evidence and every reason a placed station is not a confirmed stop (power aside). */
  private static candidateReasons(c: PlacedStation): { evidence: CandidateConnectorEvidence; reasons: CandidateUnconfirmedReason[] } {
    const reasons: CandidateUnconfirmedReason[] = [];
    let evidence: CandidateConnectorEvidence;
    if (c.verdict === null) {
      evidence = CandidateConnectorEvidenceEnum.VEHICLE_CONNECTORS_UNKNOWN;
      reasons.push(CandidateUnconfirmedReasonEnum.VEHICLE_CONNECTORS_UNKNOWN);
    } else if (c.verdict.kind === 'COMPATIBLE') {
      evidence = CandidateConnectorEvidenceEnum.VERIFIED_MATCH;
    } else {
      evidence =
        c.verdict.kind === 'UNKNOWN' && c.verdict.reason === 'NO_CONNECTOR_DATA'
          ? CandidateConnectorEvidenceEnum.NO_CONNECTOR_DATA
          : CandidateConnectorEvidenceEnum.UNVERIFIED;
      reasons.push(CandidateUnconfirmedReasonEnum.CONNECTOR_DATA_UNVERIFIED);
    }
    if (c.access !== 'VERIFIED') reasons.push(CandidateUnconfirmedReasonEnum.ACCESS_ROUTE_UNVERIFIED);
    if (c.ambiguous) reasons.push(CandidateUnconfirmedReasonEnum.ROUTE_POSITION_AMBIGUOUS);
    if (c.estimated) reasons.push(CandidateUnconfirmedReasonEnum.ROUTE_POSITION_ESTIMATED);
    return { evidence, reasons };
  }

  /**
   * A complete chain of confirmed stops to the destination, or null. Only fully confirmable stations
   * (single exact position) are considered; power must be known for a charge time.
   */
  private static planConfirmedChain(
    eligible: PlacedStation[],
    ctx: {
      start: Leg;
      targetSoc: number;
      reserve: number;
      capacityKwh: number;
      lastSegment: number;
      socAt: (leg: Leg, p: RoutePosition) => number;
      firstBreach: (leg: Leg) => RoutePosition | null;
    },
  ): { stops: CorridorChargingStop[]; finalArrivalSocPercent: number; used: Set<string>; verdicts: Map<string, boolean> } | null {
    const { targetSoc, reserve, capacityKwh, lastSegment, socAt, firstBreach } = ctx;
    // Latest reachability verdict per station; stations behind the current leg keep theirs.
    const verdicts = new Map<string, boolean>();
    const used = new Set<string>();
    const stops: CorridorChargingStop[] = [];
    let leg = ctx.start;
    for (;;) {
      const breach = firstBreach(leg);
      const current = leg;
      const reachable = eligible.filter((c) => {
        if (used.has(c.station.id) || !isAtOrAfter(c.position, current)) return false;
        const ok = (breach === null || isAtOrAfter(breach, c.position)) && socAt(current, c.position) >= reserve;
        verdicts.set(c.station.id, ok);
        return ok;
      });
      if (breach === null) break;
      // A stop is useful only if it adds charge (arrival below the target) and, charged to the target,
      // moves the next reserve breach further along the route or removes it. Under the post-charge
      // regeneration containment a small top-up before a descent can lose more credit than it adds.
      const useful = reachable.filter((c) => {
        if (c.station.maxPowerKw === null) return false;
        if (socAt(current, c.position) >= targetSoc) return false;
        const nextBreach = firstBreach({ soc: targetSoc, ...c.position, afterCharge: true });
        return nextBreach === null || isAfter(nextBreach, breach);
      });
      // Ranking: the latest useful stop on the route, then higher power, then the shorter straight-line
      // distance from the route (a geometric estimate, not a detour). Charging as late as the breach
      // allows covers the most route per stop; power only separates stations at the same position.
      useful.sort(
        (a, b) =>
          b.routeDistanceKm - a.routeDistanceKm ||
          (b.station.maxPowerKw ?? 0) - (a.station.maxPowerKw ?? 0) ||
          a.distanceFromRouteKm - b.distanceFromRouteKm,
      );
      const chosen = useful[0];
      if (!chosen || chosen.verdict?.kind !== 'COMPATIBLE' || chosen.station.maxPowerKw === null) return null;

      used.add(chosen.station.id);
      const arrivalSoc = socAt(current, chosen.position);
      stops.push({
        station: { ...chosen.station, maxPowerKw: chosen.station.maxPowerKw },
        connectorType: chosen.verdict.connectorType,
        sequence: stops.length + 1,
        routeDistanceKm: chosen.routeDistanceKm,
        distanceFromRouteKm: chosen.distanceFromRouteKm,
        arrivalSocPercent: arrivalSoc,
        departureSocPercent: targetSoc,
        chargeTime: this.estimateChargeTime({
          arrivalSocPercent: arrivalSoc,
          targetSocPercent: targetSoc,
          usableCapacityKwh: capacityKwh,
          stationPowerKw: chosen.station.maxPowerKw,
        }),
      });
      // The next leg starts at the station's own position, charged to the target.
      leg = { soc: targetSoc, ...chosen.position, afterCharge: true };
    }
    return { stops, finalArrivalSocPercent: socAt(leg, { segment: lastSegment, t: 1 }), used, verdicts };
  }
}
