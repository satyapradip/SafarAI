import { geodesicDistanceMeters, type LngLat } from '../../providers/routing/geo.js';

/**
 * Spherical route geometry for the charging planner (DEC-052).
 *
 * Model: a sphere of the Earth's mean radius (the same radius as `geodesicDistanceMeters`), points as
 * GeoJSON `[longitude, latitude]` in degrees, polyline edges as great-circle arcs (as PostGIS
 * `geography` treats them). Distances are therefore spherical: they differ from distances on the WGS84
 * ellipsoid (which PostGIS uses by default) by a small relative amount that is NOT verified here.
 * Nothing in this module claims ellipsoidal or road accuracy:
 * - `distanceMeters` from a point to the route is a straight-line (great-circle) estimate, not a detour;
 * - `alongMeters` is distance along the provider polyline, not the provider's road distance.
 *
 * Supported range (`polylineIssues`): |latitude| <= 80 deg, no edge crossing the antimeridian, no edge
 * longer than 1000 km, at least two distinct points. Inside it the formulas below are numerically
 * stable (angles from atan2 of cross and dot products).
 */

export const EARTH_MEAN_RADIUS_METERS = 6_371_008.8;
export const MAX_SUPPORTED_ABS_LATITUDE = 80;
export const MAX_EDGE_LENGTH_METERS = 1_000_000;
/** Two route positions closer than this along the route are the same pass (ambiguity detection). */
export const AMBIGUITY_MIN_SEPARATION_METERS = 1_000;
/** Another pass is "as close" when within best + 50 m or best x 1.1, whichever is larger. */
export const AMBIGUITY_ABSOLUTE_TOLERANCE_METERS = 50;
export const AMBIGUITY_RELATIVE_TOLERANCE = 0.1;

type Vec = [number, number, number];

const rad = (deg: number) => (deg * Math.PI) / 180;
const toVec = ([lng, lat]: LngLat): Vec => {
  const phi = rad(lat);
  const lambda = rad(lng);
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
};
const toLngLat = ([x, y, z]: Vec): LngLat => [
  (Math.atan2(y, x) * 180) / Math.PI,
  (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Angle between two unit vectors, stable for tiny and large angles. */
const angle = (a: Vec, b: Vec) => Math.atan2(norm(cross(a, b)), dot(a, b));

/** Validation issues of a route polyline (empty = usable). Never repaired. */
export function polylineIssues(coordinates: unknown): { field: string; message: string }[] {
  if (!Array.isArray(coordinates)) return [{ field: 'coordinates', message: 'must be an array' }];
  const issues: { field: string; message: string }[] = [];
  coordinates.forEach((c, i) => {
    const valid =
      Array.isArray(c) &&
      c.length === 2 &&
      typeof c[0] === 'number' &&
      typeof c[1] === 'number' &&
      Number.isFinite(c[0]) &&
      Number.isFinite(c[1]) &&
      Math.abs(c[0]) <= 180 &&
      Math.abs(c[1]) <= MAX_SUPPORTED_ABS_LATITUDE;
    if (!valid) {
      issues.push({ field: `coordinates.${i}`, message: `must be a finite [lng, lat] with |lat| <= ${MAX_SUPPORTED_ABS_LATITUDE}` });
    }
  });
  if (issues.length > 0) return issues;
  const points = coordinates as LngLat[];
  for (let i = 1; i < points.length; i++) {
    if (Math.abs(points[i][0] - points[i - 1][0]) >= 180) {
      issues.push({ field: `coordinates.${i}`, message: 'edge crosses the antimeridian (not supported)' });
    } else if (geodesicDistanceMeters(points[i - 1], points[i]) > MAX_EDGE_LENGTH_METERS) {
      issues.push({ field: `coordinates.${i}`, message: `edge longer than ${MAX_EDGE_LENGTH_METERS / 1000} km (not supported)` });
    }
  }
  if (dedupe(points).length < 2) issues.push({ field: 'coordinates', message: 'must contain at least two distinct points' });
  return issues;
}

/** Consecutive duplicate points removed (they carry no geometry). */
function dedupe(points: readonly LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}

export interface SegmentProjection {
  /** Fraction of the edge from its start (0..1). */
  fraction: number;
  /** Great-circle distance from the point to its nearest point on the edge. */
  distanceMeters: number;
  /** The nearest point is an edge end (the perpendicular foot falls outside the edge). */
  clamped: 'START' | 'END' | null;
}

/** Nearest point on the great-circle edge a-b to p. A zero-length edge is a point. */
export function projectOntoSegment(p: LngLat, a: LngLat, b: LngLat): SegmentProjection {
  const P = toVec(p);
  const A = toVec(a);
  const B = toVec(b);
  const ab = angle(A, B);
  const toA = angle(P, A) * EARTH_MEAN_RADIUS_METERS;
  if (ab < 1e-12) return { fraction: 0, distanceMeters: toA, clamped: 'START' };
  const n = scale(cross(A, B), 1 / norm(cross(A, B)));
  const C0 = sub(P, scale(n, dot(P, n)));
  const cLength = norm(C0);
  const toB = angle(P, B) * EARTH_MEAN_RADIUS_METERS;
  const nearestEnd = (): SegmentProjection =>
    toA <= toB ? { fraction: 0, distanceMeters: toA, clamped: 'START' } : { fraction: 1, distanceMeters: toB, clamped: 'END' };
  if (cLength < 1e-12) return nearestEnd();
  const C = scale(C0, 1 / cLength);
  const withinArc = dot(cross(A, C), n) >= 0 && dot(cross(C, B), n) >= 0;
  if (!withinArc) return nearestEnd();
  return { fraction: Math.min(1, angle(A, C) / ab), distanceMeters: angle(P, C) * EARTH_MEAN_RADIUS_METERS, clamped: null };
}

/** Great-circle point at `fraction` of the edge a-b (spherical linear interpolation). */
export function pointOnSegment(a: LngLat, b: LngLat, fraction: number): LngLat {
  const A = toVec(a);
  const B = toVec(b);
  const omega = angle(A, B);
  if (omega < 1e-12) return a;
  const s = Math.sin(omega);
  return toLngLat(add(scale(A, Math.sin((1 - fraction) * omega) / s), scale(B, Math.sin(fraction * omega) / s)));
}

export interface RoutePolyline {
  points: LngLat[];
  /** Cumulative great-circle length at each point (metres). */
  cumulativeMeters: number[];
  totalMeters: number;
}

/** A validated polyline with cumulative lengths. Call `polylineIssues` first; this throws on invalid input. */
export function buildPolyline(coordinates: readonly LngLat[]): RoutePolyline {
  const issues = polylineIssues(coordinates);
  if (issues.length > 0) throw new Error(`invalid route polyline: ${issues.map((i) => `${i.field} (${i.message})`).join(', ')}`);
  const points = dedupe(coordinates);
  const cumulativeMeters = [0];
  for (let i = 1; i < points.length; i++) {
    cumulativeMeters.push(cumulativeMeters[i - 1] + angle(toVec(points[i - 1]), toVec(points[i])) * EARTH_MEAN_RADIUS_METERS);
  }
  return { points, cumulativeMeters, totalMeters: cumulativeMeters[cumulativeMeters.length - 1] };
}

export interface RouteProjection {
  /** Distance along the polyline (metres from its start). */
  alongMeters: number;
  /** Straight-line distance from the point to the route (a geometric estimate, not a detour). */
  distanceMeters: number;
}

export interface PolylineProjection {
  /** The nearest position on the route. */
  best: RouteProjection;
  /**
   * Every local minimum of the distance along the route that is "as close" as the best one and lies
   * on a different pass (more than 1 km along the route away), ordered along the route; it includes
   * `best`. More than one entry = the projection is ambiguous (a loop or out-and-back).
   */
  passes: RouteProjection[];
  ambiguous: boolean;
}

/**
 * Projects a point onto the whole polyline. Local minima of the distance-along-route function are the
 * edges whose perpendicular foot lies inside them, and the vertices where both adjacent edges clamp.
 */
export function projectOntoPolyline(poly: RoutePolyline, p: LngLat): PolylineProjection {
  const edges = poly.points.length - 1;
  const results: SegmentProjection[] = [];
  for (let i = 0; i < edges; i++) results.push(projectOntoSegment(p, poly.points[i], poly.points[i + 1]));

  const minima: RouteProjection[] = [];
  const at = (i: number, r: SegmentProjection) => ({
    alongMeters: poly.cumulativeMeters[i] + r.fraction * (poly.cumulativeMeters[i + 1] - poly.cumulativeMeters[i]),
    distanceMeters: r.distanceMeters,
  });
  results.forEach((r, i) => {
    if (r.clamped === null) minima.push(at(i, r));
  });
  // Vertices: a local minimum when every adjacent edge's nearest point is that vertex.
  for (let v = 0; v <= edges; v++) {
    const before = v > 0 ? results[v - 1] : null;
    const after = v < edges ? results[v] : null;
    const beforeOk = before === null || before.clamped === 'END';
    const afterOk = after === null || after.clamped === 'START';
    if (beforeOk && afterOk) {
      const distanceMeters = before ? before.distanceMeters : (after as SegmentProjection).distanceMeters;
      minima.push({ alongMeters: poly.cumulativeMeters[v], distanceMeters });
    }
  }
  // A minimum always exists (the global one); merge positions closer than 1 m along the route.
  minima.sort((a, b) => a.alongMeters - b.alongMeters);
  const merged: RouteProjection[] = [];
  for (const m of minima) {
    const last = merged[merged.length - 1];
    if (last && m.alongMeters - last.alongMeters < 1) {
      if (m.distanceMeters < last.distanceMeters) merged[merged.length - 1] = m;
    } else merged.push(m);
  }
  const best = merged.reduce((a, b) => (b.distanceMeters < a.distanceMeters ? b : a));
  const limit = Math.max(best.distanceMeters + AMBIGUITY_ABSOLUTE_TOLERANCE_METERS, best.distanceMeters * (1 + AMBIGUITY_RELATIVE_TOLERANCE));
  const passes = merged.filter(
    (m) => m === best || (m.distanceMeters <= limit && Math.abs(m.alongMeters - best.alongMeters) > AMBIGUITY_MIN_SEPARATION_METERS),
  );
  return { best, passes, ambiguous: passes.length > 1 };
}

// ---------- Simplification for the corridor station query ----------

export interface SimplifiedQueryLine {
  points: LngLat[];
  /**
   * Upper bound, in the spherical model, on the distance from any point of the full polyline to the
   * simplified line: the largest sampled distance plus half the sample spacing plus 1 m numerical slack.
   */
  maxDeviationMeters: number;
  /** Sample spacing used for the deviation bound. */
  sampleSpacingMeters: number;
}

/**
 * Ramer-Douglas-Peucker simplification on the sphere (great-circle point-to-edge distance) with
 * tolerance `epsilonMeters`, followed by a measured deviation bound. Every original edge is sampled at
 * spacing <= `sampleSpacingMeters` (both ends included) and each sample's distance to the simplified edge
 * that replaces it is computed. Distance to a fixed edge is 1-Lipschitz in great-circle distance, and
 * every point of an original edge is within half a spacing of a sample on that edge, so every point of
 * the full polyline is within `maxDeviationMeters` of the simplified line (in this spherical model).
 */
export function simplifyForQuery(poly: RoutePolyline, epsilonMeters = 1_000, sampleSpacingMeters = 200): SimplifiedQueryLine {
  const pts = poly.points;
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number];
    let worst = -1;
    let worstDistance = 0;
    for (let i = first + 1; i < last; i++) {
      const d = projectOntoSegment(pts[i], pts[first], pts[last]).distanceMeters;
      if (d > worstDistance) {
        worstDistance = d;
        worst = i;
      }
    }
    if (worst !== -1 && worstDistance > epsilonMeters) {
      keep[worst] = true;
      stack.push([first, worst], [worst, last]);
    }
  }
  const kept = pts.map((_, i) => i).filter((i) => keep[i]);

  let maxSampled = 0;
  for (let k = 0; k < kept.length - 1; k++) {
    const a = pts[kept[k]];
    const b = pts[kept[k + 1]];
    for (let i = kept[k]; i < kept[k + 1]; i++) {
      const edgeLength = poly.cumulativeMeters[i + 1] - poly.cumulativeMeters[i];
      const intervals = Math.max(1, Math.ceil(edgeLength / sampleSpacingMeters));
      for (let j = 0; j <= intervals; j++) {
        const sample = pointOnSegment(pts[i], pts[i + 1], j / intervals);
        maxSampled = Math.max(maxSampled, projectOntoSegment(sample, a, b).distanceMeters);
      }
    }
  }
  return {
    points: kept.map((i) => pts[i]),
    maxDeviationMeters: maxSampled + sampleSpacingMeters / 2 + 1,
    sampleSpacingMeters,
  };
}

/** Relative margin for the PostGIS spheroid-vs-sphere difference. An UNVERIFIED assumption (DEC-052). */
export const POSTGIS_SPHEROID_MARGIN = 0.02;

/**
 * Corridor query buffer for a station radius around the full polyline:
 * ceil((radius + maxDeviation) x (1 + margin)). In the spherical model every station within `radiusMeters`
 * of the full polyline is within `radius + maxDeviation` of the simplified line (triangle inequality).
 * The margin for PostGIS's ellipsoidal distance is an assumption, not a verified bound.
 */
export function corridorQueryBufferMeters(radiusMeters: number, line: SimplifiedQueryLine): number {
  return Math.ceil((radiusMeters + line.maxDeviationMeters) * (1 + POSTGIS_SPHEROID_MARGIN));
}

// ---------- Alignment of energy-segment boundaries with the polyline ----------

export const BOUNDARY_ALIGNMENT_TOLERANCE_METERS = 200;

export interface BoundaryAlignment {
  /**
   * Along-polyline position of each boundary (index 0 = route start, last = route end), or null when
   * the boundary could not be aligned (farther than the tolerance from the line, or out of route order).
   * The route start (0) and end (total length) are anchors by definition.
   */
  alongMeters: (number | null)[];
  /** Every boundary aligned: positions between consecutive boundaries are mapped exactly. */
  aligned: boolean;
  /** Largest distance from a boundary point to the line (diagnostic). */
  maxOffsetMeters: number;
}

/**
 * Aligns the energy-segment boundaries (`boundaries[0]` = start of the first segment, `boundaries[k]` =
 * end of segment k-1) with the polyline. Boundaries are taken in route order: each is matched to the
 * nearest pass at or after the previous aligned boundary. A boundary that cannot be matched within the
 * tolerance is left null (never forced onto the line, never replaced by a chord).
 */
export function alignBoundaries(
  poly: RoutePolyline,
  boundaries: readonly LngLat[],
  toleranceMeters = BOUNDARY_ALIGNMENT_TOLERANCE_METERS,
): BoundaryAlignment {
  const last = boundaries.length - 1;
  const alongMeters: (number | null)[] = [];
  let previous = 0;
  let aligned = true;
  let maxOffsetMeters = 0;
  boundaries.forEach((point, k) => {
    const projection = projectOntoPolyline(poly, point);
    const options = projectionCandidates(poly, point).filter((c) => c.alongMeters >= previous - 1);
    const match = options.length > 0 ? options.reduce((a, b) => (b.distanceMeters < a.distanceMeters ? b : a)) : null;
    maxOffsetMeters = Math.max(maxOffsetMeters, match ? match.distanceMeters : projection.best.distanceMeters);
    const ok = match !== null && match.distanceMeters <= toleranceMeters;
    if (!ok) aligned = false;
    if (k === 0) {
      alongMeters.push(0);
    } else if (k === last) {
      alongMeters.push(poly.totalMeters);
    } else if (ok && match) {
      alongMeters.push(match.alongMeters);
      previous = match.alongMeters;
    } else {
      alongMeters.push(null);
    }
  });
  return { alongMeters, aligned, maxOffsetMeters };
}

/** Every local minimum of the distance along the route (all passes, not only "as close" ones). */
function projectionCandidates(poly: RoutePolyline, p: LngLat): RouteProjection[] {
  const out: RouteProjection[] = [];
  for (let i = 0; i < poly.points.length - 1; i++) {
    const r = projectOntoSegment(p, poly.points[i], poly.points[i + 1]);
    out.push({
      alongMeters: poly.cumulativeMeters[i] + r.fraction * (poly.cumulativeMeters[i + 1] - poly.cumulativeMeters[i]),
      distanceMeters: r.distanceMeters,
    });
  }
  return out;
}
