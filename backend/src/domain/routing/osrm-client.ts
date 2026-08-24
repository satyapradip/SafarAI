import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';

export interface OsrmRouteGeometry {
  coordinates: [number, number][]; // [longitude, latitude]
}

export interface OsrmStep {
  distance: number; // meters
  duration: number; // seconds
  geometry: OsrmRouteGeometry;
  name: string;
  maneuver: {
    type: string;
    location: [number, number];
    instruction?: string;
  };
}

export interface OsrmRouteResult {
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][]; // [lon, lat]
  steps: OsrmStep[];
}

export class OsrmClient {
  private static readonly TIMEOUT_MS = 3500;

  /**
   * Fetches driving route geometry and turn-by-turn steps from OSRM service
   */
  public static async fetchRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): Promise<OsrmRouteResult | null> {
    const coordsParam = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
    const url = `${config.OSRM_API_URL}/route/v1/driving/${coordsParam}?overview=full&geometries=geojson&steps=true&annotations=distance,duration`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SafarAI-EV-Planner/1.0',
        },
      });

      if (!response.ok) {
        logger.warn({ status: response.status, url }, 'OSRM API responded with non-200 status');
        return null;
      }

      const data = (await response.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates: [number, number][] };
          legs?: Array<{ steps?: OsrmStep[] }>;
        }>;
      };

      if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
        logger.warn({ code: data.code }, 'OSRM returned no valid driving routes');
        return null;
      }

      const primaryRoute = data.routes[0];
      const coordinates: [number, number][] = primaryRoute.geometry?.coordinates || [];

      const steps: OsrmStep[] = [];
      if (primaryRoute.legs && primaryRoute.legs.length > 0) {
        for (const leg of primaryRoute.legs) {
          if (leg.steps) {
            steps.push(...leg.steps);
          }
        }
      }

      return {
        distanceMeters: primaryRoute.distance,
        durationSeconds: primaryRoute.duration,
        coordinates,
        steps,
      };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.warn({ err: errorMessage }, 'OSRM API request timed out or failed; falling back to resilient synthesizer');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
