import { describe, it, expect } from 'vitest';
import type { LngLat } from '../../providers/routing/geo.js';
import { geodesicDistanceMeters } from '../../providers/routing/geo.js';
import {
  EARTH_MEAN_RADIUS_METERS,
  alignBoundaries,
  buildPolyline,
  corridorQueryBufferMeters,
  pointOnSegment,
  polylineIssues,
  projectOntoPolyline,
  projectOntoSegment,
  simplifyForQuery,
} from './route-geometry.js';

// Deterministic synthetic geometry (NOT real roads).
const degreesForMeters = (m: number) => (m / EARTH_MEAN_RADIUS_METERS) * (180 / Math.PI);
/** Equirectangular offset helper for building test shapes near (lng0, lat0). */
const offset = ([lng0, lat0]: LngLat, eastM: number, northM: number): LngLat => [
  lng0 + degreesForMeters(eastM) / Math.cos((lat0 * Math.PI) / 180),
  lat0 + degreesForMeters(northM),
];
/** Brute-force distance from a point to a polyline (every edge). */
const distanceToLine = (p: LngLat, line: LngLat[]) => {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) best = Math.min(best, projectOntoSegment(p, line[i], line[i + 1]).distanceMeters);
  return best;
};

describe('spherical point-to-segment projection', () => {
  // A 500 km great-circle edge along the equator: the cross-track distance of a point at latitude phi
  // above the middle is exactly R * phi.
  const a: LngLat = [0, 0];
  const b: LngLat = [degreesForMeters(500_000), 0];

  it('matches the analytic cross-track distance on a long edge', () => {
    const r = projectOntoSegment([degreesForMeters(250_000), degreesForMeters(10_000)], a, b);
    expect(r.clamped).toBeNull();
    expect(r.fraction).toBeCloseTo(0.5, 9);
    expect(r.distanceMeters).toBeCloseTo(10_000, 2);
  });

  it('clamps to the nearer end beyond either end of the edge', () => {
    const before = projectOntoSegment([-degreesForMeters(3_000), degreesForMeters(4_000)], a, b);
    expect(before).toMatchObject({ clamped: 'START', fraction: 0 });
    expect(before.distanceMeters).toBeCloseTo(geodesicDistanceMeters(a, [-degreesForMeters(3_000), degreesForMeters(4_000)]), 3);
    const after = projectOntoSegment([degreesForMeters(503_000), 0], a, b);
    expect(after).toMatchObject({ clamped: 'END', fraction: 1 });
    expect(after.distanceMeters).toBeCloseTo(3_000, 2);
  });

  it('is zero on a vertex and on the edge', () => {
    expect(projectOntoSegment(a, a, b).distanceMeters).toBeCloseTo(0, 6);
    expect(projectOntoSegment(b, a, b).distanceMeters).toBeCloseTo(0, 6);
    const mid = projectOntoSegment([degreesForMeters(123_456), 0], a, b);
    expect(mid.distanceMeters).toBeCloseTo(0, 6);
    expect(mid.fraction).toBeCloseTo(123_456 / 500_000, 9);
  });

  it('treats a zero-length edge as a point', () => {
    const r = projectOntoSegment([0, degreesForMeters(500)], a, a);
    expect(r).toMatchObject({ clamped: 'START', fraction: 0 });
    expect(r.distanceMeters).toBeCloseTo(500, 3);
  });

  it('interpolates on the great circle', () => {
    expect(pointOnSegment(a, b, 0.5)[0]).toBeCloseTo(degreesForMeters(250_000), 9);
    expect(pointOnSegment(a, a, 0.5)).toEqual(a);
  });
});

describe('polyline validation (supported range)', () => {
  it.each([
    ['a single point', [[73, 18]]],
    ['two identical points', [[73, 18], [73, 18]]],
    ['a NaN coordinate', [[73, 18], [NaN, 18.1]]],
    ['a latitude above 80 degrees', [[73, 18], [73, 81]]],
    ['an antimeridian crossing', [[179.9, 10], [-179.9, 10]]],
    ['an edge longer than 1000 km', [[70, 10], [80, 10]]],
    ['a non-array', 'nope'],
  ])('rejects %s', (_label, coordinates) => {
    expect(polylineIssues(coordinates).length).toBeGreaterThan(0);
  });

  it('accepts an Indian highway-scale polyline and removes consecutive duplicates', () => {
    const coords: LngLat[] = [[72.8688, 19.0657], [72.8688, 19.0657], [73.3, 18.8], [73.7389, 18.5913]];
    expect(polylineIssues(coords)).toEqual([]);
    const poly = buildPolyline(coords);
    expect(poly.points).toHaveLength(3);
    expect(poly.totalMeters).toBeCloseTo(
      geodesicDistanceMeters(coords[0], coords[2]) + geodesicDistanceMeters(coords[2], coords[3]),
      0,
    );
  });
});

describe('projection onto the route polyline', () => {
  const origin: LngLat = [73, 18];

  it('places a station on a curved route where a straight chord between the ends is badly wrong', () => {
    // A U-shaped route: 100 km east, 100 km north, 100 km west. One energy segment would span it, so the
    // old chord (origin to end) runs straight north along the open side of the U.
    const route: LngLat[] = [origin, offset(origin, 100_000, 0), offset(origin, 100_000, 100_000), offset(origin, 0, 100_000)];
    const station = offset(origin, 102_000, 50_000);
    const poly = buildPolyline(route);
    const p = projectOntoPolyline(poly, station);
    expect(p.ambiguous).toBe(false);
    // ~2 km (the test helper's flat offsets are approximate; the projection itself is spherical).
    expect(Math.abs(p.best.distanceMeters - 2_000)).toBeLessThan(20);
    expect(p.best.alongMeters).toBeCloseTo(150_000, -3);
    // The chord view: about 100 km from the route, half way along it.
    const chord = projectOntoSegment(station, route[0], route[3]);
    expect(chord.distanceMeters - p.best.distanceMeters).toBeGreaterThan(10_000);
  });

  it('is not ambiguous for a station beside a long straight multi-vertex road', () => {
    const route = Array.from({ length: 11 }, (_, i) => offset(origin, i * 20_000, 0));
    const p = projectOntoPolyline(buildPolyline(route), offset(origin, 97_000, 20_000));
    expect(p.ambiguous).toBe(false);
    expect(p.passes).toHaveLength(1);
    expect(p.best.alongMeters).toBeCloseTo(97_000, -2);
  });

  it('detects an out-and-back route as ambiguous', () => {
    const route: LngLat[] = [origin, offset(origin, 50_000, 0), offset(origin, 50_000, 30), offset(origin, 0, 30)];
    const p = projectOntoPolyline(buildPolyline(route), offset(origin, 20_000, 500));
    expect(p.ambiguous).toBe(true);
    expect(p.passes.length).toBeGreaterThanOrEqual(2);
    const alongs = p.passes.map((x) => x.alongMeters);
    expect(Math.max(...alongs) - Math.min(...alongs)).toBeGreaterThan(50_000);
  });

  it('detects a closed loop as ambiguous near its start and end', () => {
    // The loop closes 60 m north of its start; the station is ~30 m from the first pass and ~36 m from
    // the closing one, about 120 km later along the route.
    const route: LngLat[] = [origin, offset(origin, 30_000, 0), offset(origin, 30_000, 30_000), offset(origin, 0, 30_000), offset(origin, 0, 60)];
    const p = projectOntoPolyline(buildPolyline(route), offset(origin, 20, 30));
    expect(p.ambiguous).toBe(true);
    // A station clearly nearer one pass is not ambiguous.
    expect(projectOntoPolyline(buildPolyline(route), offset(origin, 15_000, 200)).ambiguous).toBe(false);
  });

  it('clamps stations before the start and after the end', () => {
    const route: LngLat[] = [origin, offset(origin, 50_000, 0)];
    const poly = buildPolyline(route);
    expect(projectOntoPolyline(poly, offset(origin, -5_000, 0)).best).toMatchObject({ alongMeters: 0 });
    expect(projectOntoPolyline(poly, offset(origin, 55_000, 0)).best.alongMeters).toBeCloseTo(poly.totalMeters, 3);
  });
});

/** Deterministic pseudo-random numbers (LCG) so property tests are reproducible. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('simplification for the corridor query', () => {
  const start: LngLat = [76.7, 11.4];
  const shapes: Array<[string, LngLat[]]> = [
    // Switchbacks: 150 m wiggles every 100 m (below the 200 m sample spacing).
    ['150 m switchbacks', Array.from({ length: 200 }, (_, i) => offset(start, i * 100, i % 2 === 0 ? 0 : 150))],
    // Saw-tooth with spacing below the sample spacing.
    ['saw-tooth', Array.from({ length: 300 }, (_, i) => offset(start, i * 60, (i % 3) * 120))],
    // Zig-zag just below the 1 km RDP tolerance.
    ['0.9 km zig-zag', Array.from({ length: 60 }, (_, i) => offset(start, i * 1_000, i % 2 === 0 ? 0 : 900))],
    // A tight spiral.
    [
      'spiral',
      Array.from({ length: 400 }, (_, i) => {
        const t = i / 20;
        return offset(start, Math.cos(t) * (500 + 150 * t), Math.sin(t) * (500 + 150 * t));
      }),
    ],
    // A densely sampled circle (a loop).
    ['circle', Array.from({ length: 361 }, (_, i) => offset(start, Math.cos((i * Math.PI) / 180) * 8_000, Math.sin((i * Math.PI) / 180) * 8_000))],
    // A long straight edge followed by a hairpin.
    ['straight then hairpin', [start, offset(start, 40_000, 0), offset(start, 40_400, 300), offset(start, 0, 600)]],
  ];

  it.each(shapes)('bounds the deviation of every point of the full line (%s)', (_label, coords) => {
    const poly = buildPolyline(coords);
    const line = simplifyForQuery(poly);
    expect(line.points.length).toBeLessThanOrEqual(poly.points.length);
    // Brute force: every original edge sampled every 5 m against the WHOLE simplified line.
    let observed = 0;
    for (let i = 0; i < poly.points.length - 1; i++) {
      const length = poly.cumulativeMeters[i + 1] - poly.cumulativeMeters[i];
      const n = Math.max(1, Math.ceil(length / 5));
      for (let j = 0; j <= n; j++) observed = Math.max(observed, distanceToLine(pointOnSegment(poly.points[i], poly.points[i + 1], j / n), line.points));
    }
    expect(observed).toBeLessThanOrEqual(line.maxDeviationMeters);
  });

  it.each(shapes)('keeps every station within 25 km of the full line inside the query buffer (%s)', (_label, coords) => {
    const poly = buildPolyline(coords);
    const line = simplifyForQuery(poly);
    const buffer = corridorQueryBufferMeters(25_000, line);
    const next = random(42);
    for (let k = 0; k < 200; k++) {
      // A random point of the full line, then a random offset of at most 25 km.
      const i = Math.floor(next() * (poly.points.length - 1));
      const base = pointOnSegment(poly.points[i], poly.points[i + 1], next());
      const bearing = next() * 2 * Math.PI;
      const station = offset(base, Math.cos(bearing) * 25_000 * next(), Math.sin(bearing) * 25_000 * next());
      if (distanceToLine(station, poly.points) > 25_000) continue;
      // In the spherical model; the extra margin for PostGIS's ellipsoid is an unverified assumption.
      expect(distanceToLine(station, line.points)).toBeLessThanOrEqual(25_000 + line.maxDeviationMeters);
      expect(buffer).toBeGreaterThanOrEqual(25_000 + line.maxDeviationMeters);
    }
  });

  it('simplifies a straight densely sampled road to its ends', () => {
    const coords = Array.from({ length: 500 }, (_, i) => offset(start, i * 100, 0));
    const line = simplifyForQuery(buildPolyline(coords));
    expect(line.points.length).toBeLessThan(10);
  });
});

describe('alignment of energy-segment boundaries', () => {
  const origin: LngLat = [73, 18];
  const route: LngLat[] = [origin, offset(origin, 50_000, 0), offset(origin, 50_000, 50_000), offset(origin, 100_000, 50_000)];
  const poly = buildPolyline(route);

  it('aligns boundaries that lie on the line', () => {
    const a = alignBoundaries(poly, route);
    expect(a.aligned).toBe(true);
    expect(a.alongMeters[0]).toBe(0);
    expect(a.alongMeters[1]).toBeCloseTo(poly.cumulativeMeters[1], 3);
    expect(a.alongMeters[3]).toBe(poly.totalMeters);
  });

  it('leaves a boundary more than 200 m off the line unaligned, never forced onto it', () => {
    const a = alignBoundaries(poly, [route[0], offset(route[1], 400, 300), route[2], route[3]]);
    expect(a.aligned).toBe(false);
    expect(a.alongMeters[1]).toBeNull();
    expect(a.alongMeters[2]).toBeCloseTo(poly.cumulativeMeters[2], 3);
    expect(a.maxOffsetMeters).toBeGreaterThan(200);
  });

  it('does not align a boundary out of route order', () => {
    const a = alignBoundaries(poly, [route[0], route[2], route[1], route[3]]);
    expect(a.aligned).toBe(false);
    expect(a.alongMeters[2]).toBeNull();
  });
});
