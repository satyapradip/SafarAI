import { z } from 'zod';
import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';
import { providerFailureLogFields } from '../../providers/provider-log.js';

const elevationResponseSchema = z.object({
  results: z.array(z.object({ elevation: z.number().finite() })),
});

export interface ElevationPoint {
  latitude: number;
  longitude: number;
  elevation: number;
}

export class ElevationClient {
  private static readonly TIMEOUT_MS = 3500;
  /** Points per lookup. Callers must not ask for more (see `MAX_ELEVATION_POINTS`). */
  public static readonly MAX_POINTS = 100;

  /**
   * Measured elevations (m) for exactly the given [lon, lat] points, one per point, or null when the
   * provider gives no complete answer. Every value is the provider's measurement at that point: there is
   * no downsampling and no interpolation, and more than `MAX_POINTS` points is refused (null) rather
   * than estimated.
   */
  public static async fetchElevations(
    coordinates: [number, number][] // [lon, lat]
  ): Promise<number[] | null> {
    if (!coordinates || coordinates.length === 0) {
      return [];
    }
    if (coordinates.length > this.MAX_POINTS) {
      logger.warn({ points: coordinates.length, max: this.MAX_POINTS }, 'Too many elevation points requested; elevation UNAVAILABLE');
      return null;
    }

    const locations = coordinates.map(([lon, lat]) => ({
      latitude: lat,
      longitude: lon,
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.TIMEOUT_MS);

    try {
      const response = await fetch(config.OPEN_ELEVATION_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'SafarAI-EV-Planner/1.0',
        },
        body: JSON.stringify({ locations }),
        signal: controller.signal,
      });

      if (!response.ok) {
        logger.warn({ status: response.status }, 'Open-Elevation API responded with non-200 status');
        return null;
      }

      const parsed = elevationResponseSchema.safeParse(await response.json());
      if (!parsed.success || parsed.data.results.length !== coordinates.length) {
        // Every requested point needs a measured elevation; a missing one is never filled in.
        logger.warn('Open-Elevation API response is malformed or incomplete; elevation UNAVAILABLE');
        return null;
      }
      return parsed.data.results.map((r) => r.elevation);
    } catch (err: unknown) {
      // Safe fields only: a fetch error can echo the configured URL.
      logger.warn(providerFailureLogFields('open-elevation', err), 'Open-Elevation API timed out or unreachable; elevation UNAVAILABLE');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
