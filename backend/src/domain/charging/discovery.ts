import type { DiscoveryPoint, DiscoveryRequest, DiscoveryItem } from '@safarai/types';
import type { Listing } from '../../providers/charging/discovery.js';
import { geodesicDistanceMeters } from '../../providers/routing/geo.js';
import {
  AMBIGUITY_ABSOLUTE_TOLERANCE_METERS,
  AMBIGUITY_RELATIVE_TOLERANCE,
  AMBIGUITY_MIN_SEPARATION_METERS,
  pointOnSegment,
  projectOntoPolyline,
  type RoutePolyline,
} from '../routing/route-geometry.js';

export function position(line: RoutePolyline, along: number): DiscoveryPoint {
  const end = line.cumulativeMeters.findIndex(
    (d, i) => i > 0 && d >= Math.min(along, line.totalMeters)
  );
  if (end < 1) throw new Error('Invalid route position');
  const start = line.cumulativeMeters[end - 1];
  const [longitude, latitude] = pointOnSegment(
    line.points[end - 1],
    line.points[end],
    (Math.min(along, line.totalMeters) - start) / (line.cumulativeMeters[end] - start)
  );
  return { latitude, longitude };
}

const asPair = (p: DiscoveryPoint): [number, number] => [p.longitude, p.latitude];
const key = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
export function rank(a: DiscoveryItem, b: DiscoveryItem) {
  return (
    (a.alongMeters ?? Infinity) - (b.alongMeters ?? Infinity) ||
    (a.roadMeters ?? Infinity) - (b.roadMeters ?? Infinity) ||
    (a.roadMinutes ?? Infinity) - (b.roadMinutes ?? Infinity) ||
    a.distanceMeters - b.distanceMeters ||
    a.name.localeCompare(b.name)
  );
}

// A block cannot be nearer than the distance to its first point minus its length.
// Only project within contiguous relevant spans. Keep cumulative metres relative to the original route.
function nearRoute(line: RoutePolyline, point: [number, number], radius: number) {
  const { points, cumulativeMeters } = line;
  const blocks: {start:number;end:number}[] = [];
  const margin = radius * (1 + AMBIGUITY_RELATIVE_TOLERANCE) + AMBIGUITY_ABSOLUTE_TOLERANCE_METERS;
  for (let start = 0; start < points.length - 1; start += 64) {
    const end = Math.min(start + 64, points.length - 1);
    if (
      geodesicDistanceMeters(points[start], point) >
      margin + cumulativeMeters[end] - cumulativeMeters[start]
    )
      continue;
    const last = blocks.at(-1);
    if (last && last.end === start) last.end = end;
    else blocks.push({ start, end });
  }
  const projections = blocks
    .map(({ start, end }) =>
      projectOntoPolyline(
        {
          points: points.slice(start, end + 1),
          cumulativeMeters: cumulativeMeters.slice(start, end + 1),
          totalMeters: line.totalMeters,
        },
        point
      )
    )
    .sort((a, b) => a.best.distanceMeters - b.best.distanceMeters);
  if (!projections.length) return null;
  const { best } = projections[0];
  const tolerance = Math.max(
    best.distanceMeters * AMBIGUITY_RELATIVE_TOLERANCE,
    AMBIGUITY_ABSOLUTE_TOLERANCE_METERS
  );
  const ambiguous = projections.some((p) =>
    p.passes.some(
      (pass) =>
        pass.distanceMeters <= best.distanceMeters + tolerance &&
        Math.abs(pass.alongMeters - best.alongMeters) > AMBIGUITY_MIN_SEPARATION_METERS
    )
  );
  return { best, ambiguous };
}

export function largestGapKm(line: RoutePolyline, rows: DiscoveryItem[]) {
  const anchors = [
    0,
    ...rows.flatMap((r) => (r.alongMeters === null ? [] : [r.alongMeters])),
    line.totalMeters,
  ].sort((a, b) => a - b);
  return Math.round(Math.max(...anchors.slice(1).map((v, i) => v - anchors[i])) / 1000);
}

// A directory match is only a lead. Never combine unrelated operators or transfer a live status.
export function shortlist(
  rows: Listing[],
  request: DiscoveryRequest,
  line?: RoutePolyline
): DiscoveryItem[] {
  const result: DiscoveryItem[] = [];
  const seen = new Map<string, DiscoveryItem[]>();
  const filtered = request.kind === 'chargers' && request.connectors.length > 0;
  // Process records with plug evidence first so an untyped duplicate never hides
  // a match or reintroduces a site known to have only incompatible connectors.
  const ordered = filtered
    ? [...rows.filter((r) => r.connectors.length), ...rows.filter((r) => !r.connectors.length && !r.snapshotDate)]
    : rows;
  for (const row of ordered) {
    const incompatible = filtered && row.connectors.length > 0 &&
      !row.connectors.some((c) => request.connectors.includes(c));
    const point = asPair(row);
    const projection = line && nearRoute(line, point, request.radiusKm * 1000);
    if (line && !projection) continue;
    const meters =
      projection?.best.distanceMeters ?? geodesicDistanceMeters(asPair(request.origin), point);
    if (!Number.isFinite(meters) || meters > request.radiusKm * 1000) continue;
    const id = key(row.name);
    const matches = seen.get(id) ?? [];
    const duplicate = matches.some((other) => {
      // A different known plug at the same site must not suppress a reported match.
      if (filtered && row.connectors.length && !other.connectors.some((c) => request.connectors.includes(c))) {
        return false;
      }
      return geodesicDistanceMeters(asPair(other), point) < 75;
    });
    if (id && duplicate) continue;
    const item = {
      ...row,
      distanceMeters: Math.round(meters),
      alongMeters:
        projection && !projection.ambiguous ? Math.round(projection.best.alongMeters) : null,
      roadMeters: null,
      roadMinutes: null,
    };
    matches.push(item);
    seen.set(id, matches);
    if (!incompatible) result.push(item);
  }
  return result.sort(rank);
}

// Spread the limited road lookup budget across the trip, including the first and last sections.
export function spaced<T>(rows: T[], limit: number): T[] {
  if (rows.length <= limit) return rows;
  return Array.from(
    { length: limit },
    (_, i) => rows[Math.round((i * (rows.length - 1)) / (limit - 1))]
  );
}
