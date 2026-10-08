import { redis } from '../../db/redis.js';
import { logger, ServiceUnavailableError } from '../../middleware/error.middleware.js';
import { RouteStepInput } from '../prediction/range-predictor.js';
import { OsrmClient } from './osrm-client.js';
import { OlaMapsClient } from './ola-maps-client.js';
import { ElevationClient } from './elevation-client.js';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

export interface ResilientRouteOutput {
  totalDistanceKm: number;
  totalDurationMinutes: number;
  coordinates: [number, number][]; // [lon, lat]
  steps: RouteStepInput[];
  tierUsed: 'CACHE' | 'LIVE_API';
}

export class ResilientRoutingProvider {
  private static readonly ROUTE_CACHE_TTL_SECONDS = 86400; // 24 Hours

  /**
   * Route and elevation fetch pipeline:
   * Tier 1: Redis cache of a previously fetched LIVE provider route
   * Tier 2: Live Routing (Ola Maps -> OSRM) + Open-Elevation (with 3.5s timeout)
   * Otherwise: explicit ROUTE_UNAVAILABLE failure. No synthetic geometry is ever returned or cached.
   */
  public static async getRouteWithElevations(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): Promise<ResilientRouteOutput> {
    const cacheKey = this.generateCacheKey(origin, destination);

    // ==========================================
    // Tier 1: Redis Cache Lookup
    // ==========================================
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        const parsed: Omit<ResilientRouteOutput, 'tierUsed'> & { tierUsed?: string } = JSON.parse(cached);
        // Only routes that came from a live provider may be served from cache. Entries written by the
        // removed synthetic fallback (tierUsed 'SYNTHESIZER') are ignored.
        if (parsed.tierUsed === 'LIVE_API') {
          return { ...parsed, tierUsed: 'CACHE' };
        }
      }
    } catch (cacheErr) {
      logger.warn({ cacheErr }, 'Redis cache read error in ResilientRoutingProvider; proceeding to live fetch');
    }

    // ==========================================
    // Tier 2: Live Routing APIs (Ola Maps primary -> OSRM fallback)
    // ==========================================
    const routingResult =
      (await OlaMapsClient.fetchRoute(origin, destination)) ||
      (await OsrmClient.fetchRoute(origin, destination));

    if (routingResult && routingResult.coordinates.length > 1) {
      try {
        // Fetch real-world elevations
        const elevations =
          (await ElevationClient.fetchElevations(routingResult.coordinates)) ||
          routingResult.coordinates.map(([lon, lat]) =>
            TopographicSynthesizer.synthesizeElevationMeters(lat, lon)
          );

        const steps = this.convertOsrmToRouteSteps(routingResult, elevations);

        const result: ResilientRouteOutput = {
          totalDistanceKm: Math.round((routingResult.distanceMeters / 1000) * 100) / 100,
          totalDurationMinutes: Math.round(routingResult.durationSeconds / 60),
          coordinates: routingResult.coordinates,
          steps,
          tierUsed: 'LIVE_API',
        };

        // Cache the live result
        await this.cacheRoute(cacheKey, result);
        return result;
      } catch (err) {
        logger.warn({ err }, 'Error processing live routing/elevation response');
      }
    }

    // No live provider produced a usable route: fail explicitly rather than fabricating geometry.
    throw new ServiceUnavailableError('ROUTE_UNAVAILABLE', 'No routing provider returned a usable route');
  }

  private static convertOsrmToRouteSteps(
    osrm: {
      distanceMeters: number;
      durationSeconds: number;
      coordinates: [number, number][];
      steps: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates: [number, number][] };
        maneuver?: { location: [number, number] };
      }>;
    },
    elevations: number[]
  ): RouteStepInput[] {
    const routeSteps: RouteStepInput[] = [];

    if (osrm.steps && osrm.steps.length > 0) {
      // Convert OSRM turn-by-turn steps
      let coordIndex = 0;
      const coordStep = Math.max(1, Math.floor(osrm.coordinates.length / osrm.steps.length));

      for (let i = 0; i < osrm.steps.length; i++) {
        const step = osrm.steps[i];
        const stepDistKm = Math.max(0.1, step.distance / 1000);
        const stepDurMin = Math.max(0.1, step.duration / 60);
        const avgSpeed = Math.min(130, Math.max(20, (stepDistKm / (stepDurMin / 60))));

        const startIdx = Math.min(coordIndex, osrm.coordinates.length - 1);
        coordIndex = Math.min(coordIndex + coordStep, osrm.coordinates.length - 1);
        const endIdx = coordIndex;

        const startCoord = osrm.coordinates[startIdx] || osrm.coordinates[0];
        const endCoord = osrm.coordinates[endIdx] || osrm.coordinates[osrm.coordinates.length - 1];

        const startElev = elevations[startIdx] ?? 15;
        const endElev = elevations[endIdx] ?? 15;

        routeSteps.push({
          distanceKm: Math.round(stepDistKm * 100) / 100,
          durationMinutes: Math.round(stepDurMin * 10) / 10,
          averageSpeedKmh: Math.round(avgSpeed * 10) / 10,
          startElevationMeters: startElev,
          endElevationMeters: endElev,
          startCoordinate: startCoord,
          endCoordinate: endCoord,
        });
      }
    } else {
      const providerAvgSpeedKmh = (osrm.distanceMeters / 1000) / (osrm.durationSeconds / 3600);
      if (!Number.isFinite(providerAvgSpeedKmh) || providerAvgSpeedKmh <= 0) {
        throw new Error('Provider route has no usable distance/duration');
      }
      // If OSRM returned geometry without granular steps, segment coordinates into chunks
      const segmentSize = Math.max(2, Math.floor(osrm.coordinates.length / 20));
      for (let i = 0; i < osrm.coordinates.length - 1; i += segmentSize) {
        const endIdx = Math.min(i + segmentSize, osrm.coordinates.length - 1);
        const startCoord = osrm.coordinates[i];
        const endCoord = osrm.coordinates[endIdx];

        const distKm = TopographicSynthesizer.calculateHaversineDistanceKm(
          startCoord[1],
          startCoord[0],
          endCoord[1],
          endCoord[0]
        );

        // Provider gave geometry without steps: use the provider's own average speed for the route.
        const avgSpeed = providerAvgSpeedKmh;
        const durMin = (distKm / avgSpeed) * 60;

        routeSteps.push({
          distanceKm: Math.round(distKm * 100) / 100,
          durationMinutes: Math.round(durMin * 10) / 10,
          averageSpeedKmh: Math.round(avgSpeed * 10) / 10,
          startElevationMeters: elevations[i] ?? 15,
          endElevationMeters: elevations[endIdx] ?? 15,
          startCoordinate: startCoord,
          endCoordinate: endCoord,
        });
      }
    }

    if (routeSteps.length === 0) {
      throw new Error('Provider route produced no steps');
    }
    return routeSteps;
  }

  private static generateCacheKey(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): string {
    return `cache:route:${origin.latitude.toFixed(3)}_${origin.longitude.toFixed(3)}:${destination.latitude.toFixed(3)}_${destination.longitude.toFixed(3)}`;
  }

  private static async cacheRoute(key: string, data: ResilientRouteOutput): Promise<void> {
    try {
      await redis.set(key, JSON.stringify(data), 'EX', this.ROUTE_CACHE_TTL_SECONDS);
    } catch (err) {
      logger.warn({ err }, 'Failed to set route in Redis cache');
    }
  }
}
