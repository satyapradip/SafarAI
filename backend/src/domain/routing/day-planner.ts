import type { RouteResult } from '@safarai/types';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

/**
 * Route-aware day planning. It divides the provider's route into driving days and works out the clock
 * times of each day, from provider facts only: the geometry, the step distances and the step durations.
 * Nothing is invented: a day boundary is a real point on the route, named only by its route kilometre and
 * the provider's road name (SafarAI has no reverse geocoder or verified place data, so it never guesses a
 * town). Road conditions, traffic and stops are not part of a provider drive time, and the UI says so.
 */

/**
 * The planning rules. These are product rules, not route facts, and the itinerary reports what they produced:
 * - a day is planned around TARGET hours of driving, so a short trip is not spread over every requested day;
 * - a day above LONG is a long day, above EXCESSIVE it is not a sensible single day: the plan says so;
 * - a break is suggested after MAX_CONTINUOUS minutes of continuous driving.
 */
export const DAY_PLANNING_RULES = {
  targetDailyDriveMinutes: 360,
  longDayDriveMinutes: 480,
  excessiveDayDriveMinutes: 600,
  maxContinuousDriveMinutes: 150,
  breakMinutes: 20,
  /** A break this close to the next planned stop or the day's end is left out. */
  minDriveAfterBreakMinutes: 30,
  departureItemMinutes: 10,
  /** Minimum duration in minutes required for a stop to reset continuous driving rest timer. */
  minRestDurationForResetMinutes: 20,
  /** A day boundary moves to a junction (step boundary) when one is this close in drive time. */
  boundarySnapMinutes: 15,
  /** Used only when the traveler gave no departure time; reported as a planning assumption. */
  defaultDepartureTime: '08:00',
} as const;

export type LngLat = [number, number];

export interface GeometryValidationIssue {
  field: string;
  reason: string;
  index?: number;
}

export class InvalidRouteGeometryError extends Error {
  readonly name = 'InvalidRouteGeometryError';
  constructor(
    message: string,
    readonly issues: readonly GeometryValidationIssue[] = []
  ) {
    super(message);
    Object.setPrototypeOf(this, InvalidRouteGeometryError.prototype);
  }
}

/** Validates coordinates and route distance/duration before building a route axis. */
export function validateRouteGeometry(
  coordinates: readonly LngLat[],
  totalKm: number,
  totalMinutes: number
): void {
  const issues: GeometryValidationIssue[] = [];

  if (!Array.isArray(coordinates)) {
    issues.push({ field: 'coordinates', reason: 'Coordinates must be an array' });
  } else if (coordinates.length === 0) {
    issues.push({ field: 'coordinates', reason: 'Route geometry has no coordinates' });
  } else if (coordinates.length === 1) {
    issues.push({ field: 'coordinates', reason: 'Route geometry requires at least 2 points to form a line' });
  } else {
    coordinates.forEach((point, i) => {
      if (!Array.isArray(point) || point.length < 2) {
        issues.push({ field: `coordinates[${i}]`, reason: 'Coordinate must be a [longitude, latitude] pair', index: i });
      } else {
        const [lng, lat] = point;
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
          issues.push({ field: `coordinates[${i}]`, reason: 'Coordinate values must be finite numbers', index: i });
        } else if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
          issues.push({
            field: `coordinates[${i}]`,
            reason: `Coordinate [${lng}, ${lat}] is outside geographic range (lng: -180..180, lat: -90..90)`,
            index: i,
          });
        }
      }
    });
  }

  if (!Number.isFinite(totalKm) || totalKm <= 0) {
    issues.push({ field: 'totalKm', reason: 'Total distance must be a positive finite number (> 0)' });
  }
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    issues.push({ field: 'totalMinutes', reason: 'Total duration must be a positive finite number (> 0)' });
  }

  if (issues.length > 0) {
    throw new InvalidRouteGeometryError(
      `Invalid route geometry: ${issues.map((i) => i.reason).join('; ')}`,
      issues
    );
  }
}

export interface DaySegment {
  kind: 'DRIVING' | 'NO_DRIVING';
  startKm: number;
  endKm: number;
  driveMinutes: number;
}

export type PaceStatus = 'COMFORTABLE' | 'LONG' | 'EXCESSIVE';

export interface DayPace {
  status: PaceStatus;
  longestDayDriveMinutes: number;
  drivingDays: number;
  noDrivingDays: number;
  /** The fewest days that keep every day at or under the long-day limit. */
  suggestedMinimumDays: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const floorTenth = (value: number) => Math.floor((value + 1e-9) * 10) / 10;

export interface Knot {
  km: number;
  minutes: number;
}
interface RoadSpan {
  fromKm: number;
  toKm: number;
  roadName: string;
}

/**
 * The route as a one-dimensional axis, from 0 to the provider's total distance. Positions come from the
 * geometry, drive times from the provider's steps; both are scaled so they end exactly on the provider's totals.
 */
export class RouteAxis {
  private readonly vertexKm: number[] = [];
  private readonly knots: Knot[];
  private readonly spans: RoadSpan[];

  constructor(
    private readonly coordinates: readonly LngLat[],
    route: Pick<RouteResult, 'legs'> | null | undefined,
    readonly totalKm: number,
    readonly totalMinutes: number
  ) {
    validateRouteGeometry(coordinates, totalKm, totalMinutes);

    let cumulative = 0;
    coordinates.forEach((point, i) => {
      if (i > 0) {
        const previous = coordinates[i - 1];
        cumulative += TopographicSynthesizer.calculateHaversineDistanceKm(previous[1], previous[0], point[1], point[0]);
      }
      this.vertexKm.push(cumulative);
    });
    const scale = cumulative > 0 ? totalKm / cumulative : 0;
    for (let i = 0; i < this.vertexKm.length; i++) this.vertexKm[i] *= scale;

    const rawSteps = (route?.legs ?? []).flatMap((leg) => leg?.steps ?? []);
    const validSteps = rawSteps.filter(
      (step) =>
        step &&
        Number.isFinite(step.distanceMeters) &&
        step.distanceMeters > 0 &&
        Number.isFinite(step.durationSeconds) &&
        step.durationSeconds > 0
    );
    const stepMeters = validSteps.reduce((sum, step) => sum + step.distanceMeters, 0);
    const stepSeconds = validSteps.reduce((sum, step) => sum + step.durationSeconds, 0);

    if (stepMeters > 0 && stepSeconds > 0 && Number.isFinite(stepMeters) && Number.isFinite(stepSeconds)) {
      const kmScale = totalKm / (stepMeters / 1000);
      const minuteScale = totalMinutes / (stepSeconds / 60);

      if (Number.isFinite(kmScale) && kmScale > 0 && Number.isFinite(minuteScale) && minuteScale > 0) {
        this.knots = [{ km: 0, minutes: 0 }];
        this.spans = [];
        let km = 0;
        let minutes = 0;
        for (const step of validSteps) {
          const fromKm = km;
          km += (step.distanceMeters / 1000) * kmScale;
          minutes += (step.durationSeconds / 60) * minuteScale;
          if (km > this.knots[this.knots.length - 1].km && minutes > this.knots[this.knots.length - 1].minutes) {
            this.knots.push({ km, minutes });
          }
          if (step.roadName && typeof step.roadName === 'string' && step.roadName.trim().length > 0) {
            this.spans.push({ fromKm, toKm: km, roadName: step.roadName.trim() });
          }
        }
        if (this.knots.length < 2) {
          this.knots.push({ km: totalKm, minutes: totalMinutes });
        } else {
          this.knots[this.knots.length - 1] = { km: totalKm, minutes: totalMinutes };
        }
      } else {
        this.knots = [
          { km: 0, minutes: 0 },
          { km: totalKm, minutes: totalMinutes },
        ];
        this.spans = [];
      }
    } else {
      this.knots = [
        { km: 0, minutes: 0 },
        { km: totalKm, minutes: totalMinutes },
      ];
      this.spans = [];
    }
  }

  private interpolate(from: 'km' | 'minutes', to: 'km' | 'minutes', value: number): number {
    const knots = this.knots;
    if (value <= knots[0][from]) return knots[0][to];
    for (let i = 1; i < knots.length; i++) {
      if (value <= knots[i][from]) {
        const span = knots[i][from] - knots[i - 1][from];
        const share = span > 0 ? (value - knots[i - 1][from]) / span : 1;
        return knots[i - 1][to] + share * (knots[i][to] - knots[i - 1][to]);
      }
    }
    return knots[knots.length - 1][to];
  }

  minutesAtKm(km: number): number {
    return this.interpolate('km', 'minutes', km);
  }

  kmAtMinutes(minutes: number): number {
    return this.interpolate('minutes', 'km', minutes);
  }

  /** The route position in drive time closest to `minutes`, moved to a junction when one is near. */
  boundaryKmAtMinutes(minutes: number, snapMinutes: number): number {
    let best: Knot | null = null;
    for (const knot of this.knots.slice(1, -1)) {
      const gap = Math.abs(knot.minutes - minutes);
      if (gap <= snapMinutes && (best === null || gap < Math.abs(best.minutes - minutes))) best = knot;
    }
    return best ? best.km : this.kmAtMinutes(minutes);
  }

  /** The point on the route's geometry at a route kilometre. */
  pointAtKm(km: number): LngLat {
    const coords = this.coordinates;
    const vertices = this.vertexKm;
    if (coords.length === 0) {
      throw new InvalidRouteGeometryError('Cannot interpolate point on empty coordinates');
    }
    if (coords.length === 1 || km <= 0) return coords[0];
    const totalVertexKm = vertices[vertices.length - 1];
    if (km >= totalVertexKm) return coords[coords.length - 1];

    for (let i = 1; i < coords.length; i++) {
      if (km <= vertices[i]) {
        const span = vertices[i] - vertices[i - 1];
        const share = span > 0 ? (km - vertices[i - 1]) / span : 1;
        const c0 = coords[i - 1];
        const c1 = coords[i];
        return [c0[0] + share * (c1[0] - c0[0]), c0[1] + share * (c1[1] - c0[1])];
      }
    }
    return coords[coords.length - 1];
  }

  /** The provider's road name at a route kilometre; null when the provider gave none. */
  roadAtKm(km: number): string | null {
    return this.spans.find((span) => km >= span.fromKm && km <= span.toKm)?.roadName ?? null;
  }

  /** The provider road names that cover most of a stretch, longest first (at most `limit`). */
  roadsBetween(fromKm: number, toKm: number, limit = 2): string[] {
    const lengths = new Map<string, number>();
    for (const span of this.spans) {
      const overlap = Math.min(span.toKm, toKm) - Math.max(span.fromKm, fromKm);
      if (overlap > 0) lengths.set(span.roadName, (lengths.get(span.roadName) ?? 0) + overlap);
    }
    return [...lengths.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name]) => name);
  }

  /**
   * Where a known point lies along the route: its nearest route position and how far off the route it is
   * (straight-line km, not a road detour). Used only to put a known place or station in route order.
   */
  project(latitude: number, longitude: number): { km: number; offRouteKm: number } {
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return { km: 0, offRouteKm: Number.POSITIVE_INFINITY };
    }
    const coords = this.coordinates;
    if (coords.length === 0) return { km: 0, offRouteKm: Number.POSITIVE_INFINITY };
    const lngScale = Math.cos((latitude * Math.PI) / 180);
    let best = { km: 0, offRouteKm: Number.POSITIVE_INFINITY };
    const consider = (share: number, i: number) => {
      const a = coords[i];
      const b = coords[Math.min(i + 1, coords.length - 1)];
      const offRouteKm = TopographicSynthesizer.calculateHaversineDistanceKm(
        latitude,
        longitude,
        a[1] + share * (b[1] - a[1]),
        a[0] + share * (b[0] - a[0])
      );
      if (offRouteKm < best.offRouteKm) {
        const startKm = this.vertexKm[i];
        const endKm = this.vertexKm[Math.min(i + 1, coords.length - 1)];
        best = { km: startKm + share * (endKm - startKm), offRouteKm };
      }
    };
    if (coords.length === 1) consider(0, 0);
    for (let i = 0; i < coords.length - 1; i++) {
      const ax = (coords[i + 1][0] - coords[i][0]) * lngScale;
      const ay = coords[i + 1][1] - coords[i][1];
      const px = (longitude - coords[i][0]) * lngScale;
      const py = latitude - coords[i][1];
      const lengthSquared = ax * ax + ay * ay;
      consider(lengthSquared > 0 ? Math.max(0, Math.min(1, (px * ax + py * ay) / lengthSquared)) : 0, i);
    }
    return best;
  }

  getKnots(): readonly Knot[] {
    return this.knots;
  }
}

/** Asserts that day segments form a strictly continuous, non-overlapping, valid progression. */
export function validateDaySegments(
  segments: readonly DaySegment[],
  totalKm: number,
  totalMinutes: number
): void {
  if (segments.length === 0) {
    throw new InvalidRouteGeometryError('Day segments must not be empty');
  }

  if (segments[0].startKm !== 0) {
    throw new InvalidRouteGeometryError(`First day segment must start at km 0, got ${segments[0].startKm}`);
  }

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i > 0 && Math.abs(seg.startKm - segments[i - 1].endKm) > 1e-9) {
      throw new InvalidRouteGeometryError(
        `Discontinuous day segments: day ${i + 1} starts at km ${seg.startKm} but day ${i} ended at km ${segments[i - 1].endKm}`
      );
    }
    if (seg.kind === 'DRIVING') {
      if (seg.endKm <= seg.startKm) {
        throw new InvalidRouteGeometryError(
          `Driving day ${i + 1} has non-positive distance: startKm=${seg.startKm}, endKm=${seg.endKm}`
        );
      }
      if (seg.driveMinutes <= 0) {
        throw new InvalidRouteGeometryError(
          `Driving day ${i + 1} has non-positive duration: driveMinutes=${seg.driveMinutes}`
        );
      }
    } else if (seg.kind === 'NO_DRIVING') {
      if (
        Math.abs(seg.startKm - totalKm) > 1e-9 ||
        Math.abs(seg.endKm - totalKm) > 1e-9 ||
        seg.driveMinutes !== 0
      ) {
        throw new InvalidRouteGeometryError(
          `Non-driving day ${i + 1} must have 0 distance and 0 minutes at route end, got startKm=${seg.startKm}, endKm=${seg.endKm}, minutes=${seg.driveMinutes}`
        );
      }
    }
  }

  const lastSegment = segments[segments.length - 1];
  if (Math.abs(lastSegment.endKm - totalKm) > 1e-9) {
    throw new InvalidRouteGeometryError(
      `Last day segment must end at route totalKm (${totalKm}), got ${lastSegment.endKm}`
    );
  }

  const totalDriveMinutes = segments.reduce((sum, s) => sum + s.driveMinutes, 0);
  if (Math.abs(totalDriveMinutes - totalMinutes) > 1e-9) {
    throw new InvalidRouteGeometryError(
      `Sum of day drive minutes (${totalDriveMinutes}) does not match route total (${totalMinutes})`
    );
  }
}

/**
 * Divides the route into `totalDays`. Driving takes as many days as the route needs at the target daily
 * drive (never more than the days requested), split by drive time, so a slow stretch gets fewer kilometres
 * than a fast one. Remaining days have no driving: a short route is not cut into pieces to fill the calendar.
 * Day totals add up exactly to the provider's totals.
 *
 * Collision prevention guarantees:
 * - Boundaries strictly advance (no zero-distance driving days);
 * - Step junction snapping checks monotonicity and minimum daily thresholds;
 * - All segments are validated before being returned.
 */
export function planDaySegments(axis: RouteAxis, totalDays: number): DaySegment[] {
  if (totalDays < 1) {
    throw new InvalidRouteGeometryError('Total days must be at least 1');
  }
  if (axis.totalKm <= 0 || axis.totalMinutes <= 0) {
    throw new InvalidRouteGeometryError('Route distance and duration must be greater than zero to plan day segments');
  }

  const { targetDailyDriveMinutes, boundarySnapMinutes } = DAY_PLANNING_RULES;
  // Maximum driving days that can physically have positive distance (>= 0.1 km) and positive minutes (>= 1 min)
  // Uses unrounded distance with numerical epsilon to avoid creating phantom driving days beyond physical distance
  const maxPhysicalDaysByKm = Math.max(1, Math.floor((axis.totalKm + 1e-9) / 0.1));
  const maxPhysicalDaysByMinutes = Math.max(1, Math.floor(axis.totalMinutes));
  const maxSupportedDrivingDays = Math.min(maxPhysicalDaysByKm, maxPhysicalDaysByMinutes);

  const targetDrivingDays = Math.max(1, Math.ceil(axis.totalMinutes / targetDailyDriveMinutes));
  const drivingDays = Math.max(1, Math.min(totalDays, targetDrivingDays, maxSupportedDrivingDays));

  const roundedKm: number[] = [0];
  const roundedMinutes: number[] = [0];

  for (let day = 1; day < drivingDays; day++) {
    const targetMinutes = (axis.totalMinutes * day) / drivingDays;
    const rawKm = axis.kmAtMinutes(targetMinutes);

    const prevKm = roundedKm[day - 1];
    const remainingDays = drivingDays - day;
    const minKm = round1(prevKm + 0.1);
    const maxKm = floorTenth(axis.totalKm - remainingDays * 0.1);

    const prevMin = roundedMinutes[day - 1];
    const minMin = prevMin + 1;
    const maxMin = axis.totalMinutes - remainingDays;

    let chosenKm = round1(Math.max(minKm, Math.min(maxKm, rawKm)));

    // Try snapping to a knot junction within snap range that strictly satisfies day constraints
    let bestGap = Infinity;
    for (const knot of axis.getKnots().slice(1, -1)) {
      const gap = Math.abs(knot.minutes - targetMinutes);
      const knotRoundKm = round1(knot.km);
      if (
        gap <= boundarySnapMinutes &&
        gap < bestGap &&
        knotRoundKm >= minKm &&
        knotRoundKm <= maxKm &&
        knot.minutes >= minMin &&
        knot.minutes <= maxMin
      ) {
        bestGap = gap;
        chosenKm = knotRoundKm;
      }
    }

    roundedKm.push(chosenKm);

    const targetMinuteForKm = Math.round(axis.minutesAtKm(chosenKm));
    const chosenMin = Math.max(minMin, Math.min(maxMin, targetMinuteForKm));
    roundedMinutes.push(chosenMin);
  }

  // Exact total distance from provider facts; never rounded to prevent phantom distance or boundary gaps
  roundedKm.push(axis.totalKm);
  roundedMinutes.push(axis.totalMinutes);

  const segments: DaySegment[] = [];
  for (let day = 0; day < totalDays; day++) {
    if (day < drivingDays) {
      segments.push({
        kind: 'DRIVING',
        startKm: roundedKm[day],
        endKm: roundedKm[day + 1],
        driveMinutes: roundedMinutes[day + 1] - roundedMinutes[day],
      });
    } else {
      segments.push({ kind: 'NO_DRIVING', startKm: axis.totalKm, endKm: axis.totalKm, driveMinutes: 0 });
    }
  }

  // Validate the resulting segments before returning
  validateDaySegments(segments, axis.totalKm, axis.totalMinutes);

  return segments;
}

/** How demanding the planned days are, and the fewest days that would keep each one within the long-day limit. */
export function assessPace(segments: readonly DaySegment[], totalMinutes: number): DayPace {
  const { longDayDriveMinutes, excessiveDayDriveMinutes } = DAY_PLANNING_RULES;
  const longest = Math.max(0, ...segments.map((segment) => segment.driveMinutes));
  const drivingDays = segments.filter((segment) => segment.kind === 'DRIVING').length;
  const noDrivingDays = segments.length - drivingDays;
  const suggestedMinimumDays = Math.max(1, Math.ceil(totalMinutes / longDayDriveMinutes));

  let planningLimitation: string | undefined;
  if (longest > excessiveDayDriveMinutes) {
    planningLimitation = `This route includes an excessive driving day (${formatDriveTime(longest)}). We strongly recommend planning at least ${suggestedMinimumDays} days.`;
  } else if (longest > longDayDriveMinutes) {
    planningLimitation = `This route includes a long driving day (${formatDriveTime(longest)}). Consider taking extra rest stops or adding a day.`;
  } else if (noDrivingDays > 0) {
    planningLimitation = `The planned drive completes in ${drivingDays} day(s); the remaining ${noDrivingDays} day(s) are free destination days.`;
  }

  return {
    status: longest > excessiveDayDriveMinutes ? 'EXCESSIVE' : longest > longDayDriveMinutes ? 'LONG' : 'COMFORTABLE',
    longestDayDriveMinutes: longest,
    drivingDays,
    noDrivingDays,
    suggestedMinimumDays,
    ...(planningLimitation ? { planningLimitation } : {}),
  };
}

/** A stop placed on the day's timeline at its route kilometre. */
export interface TimelineStop<T> {
  km: number;
  minutes: number;
  payload: T;
  /** Whether this stop counts as a rest break that resets continuous driving. Defaults to (minutes >= minRestDurationForResetMinutes). */
  qualifiesAsRest?: boolean;
}

export type TimelineEntry<T> =
  | { kind: 'DEPARTURE'; startMinute: number; endMinute: number; km: number; dayOffset: number }
  | { kind: 'DRIVE'; startMinute: number; endMinute: number; fromKm: number; toKm: number; dayOffset: number }
  | { kind: 'BREAK'; startMinute: number; endMinute: number; km: number; dayOffset: number }
  | { kind: 'STOP'; startMinute: number; endMinute: number; km: number; payload: T; dayOffset: number };

export interface DayTimelineMetrics {
  totalDrivingMinutes: number;
  totalRestMinutes: number;
  totalChargingMinutes: number;
  totalMealMinutes: number;
  totalOtherStopMinutes: number;
  totalElapsedMinutes: number;
}

export interface DayTimelineResult<T> {
  entries: TimelineEntry<T>[];
  endMinute: number;
  metrics: DayTimelineMetrics;
}

/** Validates that timeline entries are non-overlapping, chronologically ordered, and have non-negative durations. */
export function validateTimelineEntries<T>(entries: readonly TimelineEntry<T>[]): void {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.startMinute < 0 || entry.endMinute < 0) {
      throw new InvalidRouteGeometryError(
        `Timeline entry ${i} (${entry.kind}) has negative minutes: start=${entry.startMinute}, end=${entry.endMinute}`
      );
    }
    if (entry.endMinute < entry.startMinute) {
      throw new InvalidRouteGeometryError(
        `Timeline entry ${i} (${entry.kind}) has end before start: start=${entry.startMinute}, end=${entry.endMinute}`
      );
    }
    if (i > 0) {
      const prev = entries[i - 1];
      if (entry.startMinute < prev.endMinute) {
        throw new InvalidRouteGeometryError(
          `Overlapping timeline entries: entry ${i - 1} (${prev.kind}) ended at ${prev.endMinute} but entry ${i} (${entry.kind}) started at ${entry.startMinute}`
        );
      }
    }
  }
}

/**
 * One driving day's timeline, in minutes after that day's midnight: departure, then drive stretches timed by
 * the provider, interrupted by the day's stops in route order and by suggested breaks.
 *
 * Enforces rest policy:
 * - Breaks are inserted when continuous driving reaches maxContinuousDriveMinutes.
 * - Stops only reset continuous driving if they qualify as rest (explicit qualifiesAsRest or duration >= minRestDurationForResetMinutes).
 * - Distinguishes continuous driving, total driving, rest, charging, and meals.
 * - Guarantees non-overlapping, strictly monotonic timeline entries.
 */
export function buildDayTimeline<T>(
  axis: RouteAxis,
  segment: DaySegment,
  departureMinute: number,
  stops: readonly TimelineStop<T>[]
): DayTimelineResult<T> {
  if (departureMinute < 0) {
    throw new InvalidRouteGeometryError(`Departure minute cannot be negative, got ${departureMinute}`);
  }

  const {
    departureItemMinutes,
    maxContinuousDriveMinutes,
    breakMinutes,
    minDriveAfterBreakMinutes,
    minRestDurationForResetMinutes,
  } = DAY_PLANNING_RULES;

  const ordered = [...stops].sort((a, b) => a.km - b.km);
  const entries: TimelineEntry<T>[] = [];
  let clock = departureMinute + departureItemMinutes;
  entries.push({
    kind: 'DEPARTURE',
    startMinute: departureMinute,
    endMinute: clock,
    km: segment.startKm,
    dayOffset: Math.floor(departureMinute / 1440),
  });

  let totalDrivingMinutes = 0;
  let totalRestMinutes = 0;
  let totalChargingMinutes = 0;
  let totalMealMinutes = 0;
  let totalOtherStopMinutes = 0;

  let position = segment.startKm;
  let continuous = 0;
  let nextStop = 0;

  while (position < segment.endKm || nextStop < ordered.length) {
    const stop = ordered[nextStop];
    const targetKm = stop ? Math.min(Math.max(stop.km, position), segment.endKm) : segment.endKm;
    const minutesToTarget = axis.minutesAtKm(targetKm) - axis.minutesAtKm(position);
    const roomBeforeBreak = maxContinuousDriveMinutes - continuous;
    const breakFirst =
      minutesToTarget > roomBeforeBreak && minutesToTarget - roomBeforeBreak >= minDriveAfterBreakMinutes;

    if (breakFirst) {
      const breakKm = axis.kmAtMinutes(axis.minutesAtKm(position) + roomBeforeBreak);
      const driveStart = entries.length > 0 ? entries[entries.length - 1].endMinute : Math.round(clock);
      const driveEnd = Math.max(driveStart, Math.round(clock + roomBeforeBreak));

      entries.push({
        kind: 'DRIVE',
        startMinute: driveStart,
        endMinute: driveEnd,
        fromKm: position,
        toKm: breakKm,
        dayOffset: Math.floor(driveStart / 1440),
      });
      totalDrivingMinutes += roomBeforeBreak;

      const breakStart = driveEnd;
      const breakEnd = Math.max(breakStart, Math.round(breakStart + breakMinutes));

      entries.push({
        kind: 'BREAK',
        startMinute: breakStart,
        endMinute: breakEnd,
        km: breakKm,
        dayOffset: Math.floor(breakStart / 1440),
      });
      totalRestMinutes += breakMinutes;

      clock = clock + roomBeforeBreak + breakMinutes;
      position = breakKm;
      continuous = 0; // Break always resets continuous driving
      continue;
    }

    if (targetKm > position) {
      const driveStart = entries.length > 0 ? entries[entries.length - 1].endMinute : Math.round(clock);
      const driveEnd = Math.max(driveStart, Math.round(clock + minutesToTarget));

      entries.push({
        kind: 'DRIVE',
        startMinute: driveStart,
        endMinute: driveEnd,
        fromKm: position,
        toKm: targetKm,
        dayOffset: Math.floor(driveStart / 1440),
      });
      totalDrivingMinutes += minutesToTarget;
      clock = clock + minutesToTarget;
      continuous += minutesToTarget;
      position = targetKm;
    }

    if (stop) {
      const stopStart = entries.length > 0 ? entries[entries.length - 1].endMinute : Math.round(clock);
      const stopEnd = Math.max(stopStart, Math.round(clock + stop.minutes));

      entries.push({
        kind: 'STOP',
        startMinute: stopStart,
        endMinute: stopEnd,
        km: stop.km,
        payload: stop.payload,
        dayOffset: Math.floor(stopStart / 1440),
      });

      // Track stop type metrics
      const payloadObj = stop.payload as { kind?: string } | null;
      if (payloadObj && typeof payloadObj === 'object' && typeof payloadObj.kind === 'string') {
        if (payloadObj.kind === 'CHARGING') {
          totalChargingMinutes += stop.minutes;
        } else if (payloadObj.kind === 'FOOD') {
          totalMealMinutes += stop.minutes;
        } else {
          totalOtherStopMinutes += stop.minutes;
        }
      } else {
        totalOtherStopMinutes += stop.minutes;
      }

      // Rest policy check:
      // Charging is vehicle energy replenishment, NOT driver rest.
      // A CHARGING stop NEVER resets continuous driving timer unless explicitly flagged with qualifiesAsRest: true.
      // Other stops (e.g. meals or rest stops) reset continuous driving if explicitly flagged or if duration >= minRestDurationForResetMinutes.
      const payloadKind =
        payloadObj && typeof payloadObj === 'object' && typeof payloadObj.kind === 'string'
          ? payloadObj.kind
          : undefined;

      const countsAsRest =
        stop.qualifiesAsRest !== undefined
          ? stop.qualifiesAsRest
          : payloadKind !== 'CHARGING' && stop.minutes >= minRestDurationForResetMinutes;

      if (countsAsRest) {
        continuous = 0;
        // Only increment totalRestMinutes if the stop was not already counted in another category (like FOOD or CHARGING)
        if (payloadKind !== 'FOOD' && payloadKind !== 'CHARGING') {
          totalRestMinutes += stop.minutes;
        }
      }

      clock = clock + stop.minutes;
      nextStop++;
    }
  }

  validateTimelineEntries(entries);

  const roundedEnd = entries.length > 0 ? entries[entries.length - 1].endMinute : Math.round(clock);
  return {
    entries,
    endMinute: roundedEnd,
    metrics: {
      totalDrivingMinutes: Math.round(totalDrivingMinutes),
      totalRestMinutes: Math.round(totalRestMinutes),
      totalChargingMinutes: Math.round(totalChargingMinutes),
      totalMealMinutes: Math.round(totalMealMinutes),
      totalOtherStopMinutes: Math.round(totalOtherStopMinutes),
      totalElapsedMinutes: roundedEnd - departureMinute,
    },
  };
}

/** "08:30" as minutes after midnight; null unless it is a valid 24-hour time. */
export function parseClockTime(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export interface EventClockTime {
  /** Absolute elapsed minutes from base day midnight. */
  absoluteMinutes: number;
  /** Calendar day offset (0 for same day, 1 for next day, etc.). */
  dayOffset: number;
  /** ISO date YYYY-MM-DD for this event. */
  date: string;
  /** Local clock time: "hh:mm AM/PM". */
  clockTime: string;
  /** Hour in 24-hour time (0-23). */
  hour24: number;
  /** Minute (0-59). */
  minute: number;
}

/** Associates an elapsed minute with its exact calendar date and local clock time. */
export function computeEventClockTime(baseIsoDate: string, absoluteMinutes: number): EventClockTime {
  if (absoluteMinutes < 0 || !Number.isFinite(absoluteMinutes)) {
    throw new InvalidRouteGeometryError(`Event minutes must be non-negative and finite, got ${absoluteMinutes}`);
  }
  const rounded = Math.round(absoluteMinutes);
  const dayOffset = Math.floor(rounded / 1440);
  const minuteOfDay = rounded % 1440;
  const hour24 = Math.floor(minuteOfDay / 60);
  const min = minuteOfDay % 60;
  const displayHour = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const ampm = hour24 < 12 ? 'AM' : 'PM';
  const clockTime = `${String(displayHour).padStart(2, '0')}:${String(min).padStart(2, '0')} ${ampm}`;
  const date = addCalendarDays(baseIsoDate, dayOffset);

  return {
    absoluteMinutes: rounded,
    dayOffset,
    date,
    clockTime,
    hour24,
    minute: min,
  };
}

/**
 * An itinerary time slot ("hh:mm AM - hh:mm PM") for minutes after midnight.
 * Validates non-negative times and end >= start.
 */
export function timeSlotFromMinutes(startMinute: number, endMinute: number): string {
  if (startMinute < 0 || !Number.isFinite(startMinute)) {
    throw new InvalidRouteGeometryError(`Start minute must be non-negative and finite, got ${startMinute}`);
  }
  if (endMinute < startMinute || !Number.isFinite(endMinute)) {
    throw new InvalidRouteGeometryError(
      `End minute (${endMinute}) must be greater than or equal to start minute (${startMinute})`
    );
  }
  const format = (minute: number) => {
    const rounded = Math.round(minute);
    const hour24 = Math.floor(rounded / 60) % 24;
    const min = rounded % 60;
    const displayHour = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(displayHour).padStart(2, '0')}:${String(min).padStart(2, '0')} ${hour24 < 12 ? 'AM' : 'PM'}`;
  };
  return `${format(startMinute)} - ${format(endMinute)}`;
}

/** Combines calendar date arithmetic with time slot formatting to verify midnight transitions. */
export function timeSlotWithDate(
  baseIsoDate: string,
  startMinute: number,
  endMinute: number
): { timeSlot: string; startDate: string; endDate: string; spansMidnight: boolean } {
  const startEvent = computeEventClockTime(baseIsoDate, startMinute);
  const endEvent = computeEventClockTime(baseIsoDate, endMinute);
  return {
    timeSlot: timeSlotFromMinutes(startMinute, endMinute),
    startDate: startEvent.date,
    endDate: endEvent.date,
    spansMidnight: startEvent.date !== endEvent.date,
  };
}

/** "5h 20m" / "45m". */
export function formatDriveTime(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  return hours > 0 ? `${hours}h ${rounded % 60}m` : `${rounded}m`;
}

/** A calendar date offset, in pure calendar arithmetic: independent of the server's time zone and DST. */
export function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export interface DayBoundaryEndpoint {
  km: number;
  coordinates: LngLat;
  roadName: string | null;
  /** Whether verified accommodation or rest facilities exist at this point. */
  isVerifiedRestLocation: boolean;
  /** Explanatory note when unverified. */
  unverifiedNotice?: string;
}

/** Describes an overnight day boundary endpoint, explicitly identifying whether it is verified accommodation. */
export function describeOvernightEndpoint(
  axis: RouteAxis,
  km: number,
  verifiedPlace?: { name: string; coordinates: LngLat } | null
): DayBoundaryEndpoint {
  const coords = axis.pointAtKm(km);
  const roadName = axis.roadAtKm(km);
  if (verifiedPlace) {
    return {
      km,
      coordinates: verifiedPlace.coordinates,
      roadName,
      isVerifiedRestLocation: true,
    };
  }
  return {
    km,
    coordinates: coords,
    roadName,
    isVerifiedRestLocation: false,
    unverifiedNotice: `SafarAI has no verified accommodation or rest facilities on record near route km ${Math.round(km)}. This is an unconfirmed overnight point along the corridor; verify and arrange your own lodging before you set off.`,
  };
}

export interface FormattedTimelineSlot {
  timeSlot: string;
  startDate: string;
  endDate: string;
  startDayOffset: number;
  endDayOffset: number;
  spansMidnight: boolean;
  spansMultiDay: boolean;
}

/** Formats a timeline entry into an itinerary slot and explicit calendar dates. */
export function formatTimelineSlot(
  baseIsoDate: string,
  startMinute: number,
  endMinute: number
): FormattedTimelineSlot {
  const startEvent = computeEventClockTime(baseIsoDate, startMinute);
  const endEvent = computeEventClockTime(baseIsoDate, endMinute);
  return {
    timeSlot: timeSlotFromMinutes(startMinute, endMinute),
    startDate: startEvent.date,
    endDate: endEvent.date,
    startDayOffset: startEvent.dayOffset,
    endDayOffset: endEvent.dayOffset,
    spansMidnight: startEvent.date !== endEvent.date,
    spansMultiDay: endEvent.dayOffset - startEvent.dayOffset > 1,
  };
}

