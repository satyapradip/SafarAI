import type { RouteResult } from '@safarai/types';
import { RouteStepInput } from '../prediction/range-predictor.js';
import { routeOutcomeError, routingService } from '../../services/routing.service.js';
import { config } from '../../config/index.js';
import { backupElevation } from '../../providers/routing/backup-elevation.js';
import { ElevationClient } from './elevation-client.js';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

export interface ResilientRouteOutput {
  /** The canonical, validated provider route (geometry, totals, legs, steps, provenance). */
  route: RouteResult;
  /** Provider distance (km, 2 dp) and duration (min), from `route`. Never step sums or estimates. */
  totalDistanceKm: number;
  totalDurationMinutes: number;
  coordinates: [number, number][]; // [lon, lat], = route.geometry.coordinates
  /** Energy-engine input segments derived from the provider route. Elevation null = UNAVAILABLE. */
  steps: RouteStepInput[];
  elevationAvailable: boolean;
  tierUsed: 'CACHE' | 'LIVE_API';
}

/** Speed bounds of the legacy energy input (energy-model heuristic, unchanged; Energy step). */
const MIN_SEGMENT_SPEED_KMH = 20;
const MAX_SEGMENT_SPEED_KMH = 130;
/** Geometry-only routes are cut into at most this many energy segments (as before). */
const GEOMETRY_SEGMENTS = 20;

interface Segment {
  distanceKm: number;
  durationMinutes: number;
  start: [number, number];
  end: [number, number];
}

/**
 * Legacy compatibility adapter (DEC-048). Routing itself lives in `RoutingService`; this keeps the
 * `getRouteWithElevations` signature for the existing route and itinerary planners:
 * - the route is the canonical `RouteResult` (cache → primary → fallback → explicit error);
 * - elevation is looked up afterwards, is never part of the route or the route cache, and is null
 *   when the elevation provider gives nothing (no synthesized terrain);
 * - a route that is not READY throws the canonical error (503/422/502).
 */
export class ResilientRoutingProvider {
  public static async getRouteWithElevations(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): Promise<ResilientRouteOutput> {
    const outcome = await routingService.calculate({
      origin: { latitude: origin.latitude, longitude: origin.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
      profile: null,
    });
    if (outcome.route.status !== 'READY') throw routeOutcomeError(outcome.route, outcome.attempts);
    const route = outcome.route.data;

    const segments = this.mergeSegments(this.energySegments(route), ElevationClient.MAX_POINTS - 1);
    const boundaries: [number, number][] = segments.length > 0 ? [segments[0].start, ...segments.map((s) => s.end)] : [];
    const elevations = await this.elevationProfile(boundaries);
    const elevationAvailable = elevations !== null;

    const steps: RouteStepInput[] = segments.map((segment, i) => {
      const speed = segment.distanceKm / (segment.durationMinutes / 60);
      return {
        distanceKm: Math.round(segment.distanceKm * 1000) / 1000,
        durationMinutes: Math.round(segment.durationMinutes * 100) / 100,
        averageSpeedKmh: Math.round(Math.min(MAX_SEGMENT_SPEED_KMH, Math.max(MIN_SEGMENT_SPEED_KMH, speed)) * 10) / 10,
        startElevationMeters: elevations ? elevations[i] : null,
        endElevationMeters: elevations ? elevations[i + 1] : null,
        startCoordinate: segment.start,
        endCoordinate: segment.end,
      };
    });

    return {
      route,
      totalDistanceKm: Math.round(route.distanceMeters / 10) / 100,
      totalDurationMinutes: Math.round(route.durationSeconds / 60),
      coordinates: route.geometry.coordinates,
      steps,
      elevationAvailable,
      tierUsed: route.servedFrom === 'CACHE' ? 'CACHE' : 'LIVE_API',
    };
  }

  // Keep the provider route usable even when both elevation services fail.
  // Use one complete measured profile, never a mix of providers or zero-filled gaps.
  private static async elevationProfile(points: [number, number][]) {
    if (!points.length) return null;
    const primary = await ElevationClient.fetchElevations(points).catch(() => null);
    if (primary && primary.length === points.length && primary.every((value) =>
      Number.isFinite(value) && value >= ElevationClient.MIN_PLAUSIBLE_ELEVATION_M &&
      value <= ElevationClient.MAX_PLAUSIBLE_ELEVATION_M
    )) return primary;

    return config.ELEVATION_FALLBACK_URL
      ? backupElevation(config.ELEVATION_FALLBACK_URL, points)
      : null;
  }

  /**
   * Merge consecutive segments so there are at most `maxSegments` (one measured elevation per
   * boundary, within one lookup). A merged segment runs from its first start to its last end with the
   * summed provider distance and duration: nothing is interpolated. Relief between merged boundaries
   * is not resolved (a known resolution limit, recorded in DEC-048).
   */
  private static mergeSegments(segments: Segment[], maxSegments: number): Segment[] {
    if (segments.length <= maxSegments) return segments;
    const groupSize = Math.ceil(segments.length / maxSegments);
    const merged: Segment[] = [];
    for (let i = 0; i < segments.length; i += groupSize) {
      const group = segments.slice(i, i + groupSize);
      merged.push({
        distanceKm: group.reduce((sum, s) => sum + s.distanceKm, 0),
        durationMinutes: group.reduce((sum, s) => sum + s.durationMinutes, 0),
        start: group[0].start,
        end: group[group.length - 1].end,
      });
    }
    return merged;
  }

  /**
   * Energy segments from the provider route. With provider steps, each step runs from its own
   * location to the next step's (the last one to the geometry end) with the provider's step distance
   * and duration. Without steps, the geometry is cut into pieces and the provider's total distance and
   * duration are shared out in proportion to each piece's length. Zero-length steps carry no energy
   * and are skipped; a step with distance but no duration takes the route's average speed.
   */
  private static energySegments(route: RouteResult): Segment[] {
    const coords = route.geometry.coordinates;
    const routeEnd = coords[coords.length - 1];
    const averageKmPerMinute = route.durationSeconds > 0 ? route.distanceMeters / 1000 / (route.durationSeconds / 60) : 0;
    const steps = route.legs.flatMap((leg) => leg.steps);

    if (steps.length > 0) {
      const segments: Segment[] = [];
      steps.forEach((step, i) => {
        if (step.distanceMeters <= 0) return;
        const distanceKm = step.distanceMeters / 1000;
        const durationMinutes =
          step.durationSeconds > 0 ? step.durationSeconds / 60 : averageKmPerMinute > 0 ? distanceKm / averageKmPerMinute : 0;
        if (durationMinutes <= 0) return;
        segments.push({
          distanceKm,
          durationMinutes,
          start: step.location,
          end: i + 1 < steps.length ? steps[i + 1].location : routeEnd,
        });
      });
      if (segments.length > 0) return segments;
    }

    if (route.distanceMeters <= 0 || route.durationSeconds <= 0) return [];
    const pieceSize = Math.max(1, Math.ceil((coords.length - 1) / GEOMETRY_SEGMENTS));
    const pieces: Array<{ start: [number, number]; end: [number, number]; length: number }> = [];
    for (let i = 0; i < coords.length - 1; i += pieceSize) {
      const start = coords[i];
      const end = coords[Math.min(i + pieceSize, coords.length - 1)];
      pieces.push({ start, end, length: TopographicSynthesizer.calculateHaversineDistanceKm(start[1], start[0], end[1], end[0]) });
    }
    const totalLength = pieces.reduce((sum, p) => sum + p.length, 0);
    if (totalLength <= 0) return [];
    return pieces
      .filter((p) => p.length > 0)
      .map((p) => ({
        distanceKm: (route.distanceMeters / 1000) * (p.length / totalLength),
        durationMinutes: (route.durationSeconds / 60) * (p.length / totalLength),
        start: p.start,
        end: p.end,
      }));
  }
}
