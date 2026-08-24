import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';

export interface ElevationPoint {
  latitude: number;
  longitude: number;
  elevation: number;
}

export class ElevationClient {
  private static readonly TIMEOUT_MS = 3500;
  private static readonly MAX_BATCH_SIZE = 100;

  /**
   * Look up 3D elevations for a list of coordinates
   */
  public static async fetchElevations(
    coordinates: [number, number][] // [lon, lat]
  ): Promise<number[] | null> {
    if (!coordinates || coordinates.length === 0) {
      return [];
    }

    // Downsample if coordinates exceed max batch size to maintain fast response time
    const sampledCoords = this.downsampleCoordinates(coordinates, this.MAX_BATCH_SIZE);
    const locations = sampledCoords.map(([lon, lat]) => ({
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

      const data = (await response.json()) as { results?: Array<{ elevation: number }> };
      if (!data.results || !Array.isArray(data.results)) {
        logger.warn('Open-Elevation API response missing results array');
        return null;
      }

      // Map back to original coordinate length via linear interpolation
      const sampledElevations: number[] = data.results.map((r) => r.elevation || 0);
      return this.interpolateElevations(sampledElevations, coordinates.length);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.warn({ err: errorMessage }, 'Open-Elevation API timed out or unreachable; using topographic synthesis');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private static downsampleCoordinates(
    coords: [number, number][],
    maxPoints: number
  ): [number, number][] {
    if (coords.length <= maxPoints) return coords;
    const step = (coords.length - 1) / (maxPoints - 1);
    const result: [number, number][] = [];
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.min(Math.round(i * step), coords.length - 1);
      result.push(coords[idx]);
    }
    return result;
  }

  private static interpolateElevations(
    sampled: number[],
    targetLength: number
  ): number[] {
    if (sampled.length === targetLength) return sampled;
    if (sampled.length === 0) return new Array(targetLength).fill(10);
    if (sampled.length === 1) return new Array(targetLength).fill(sampled[0]);

    const result: number[] = [];
    const scale = (sampled.length - 1) / (targetLength - 1);

    for (let i = 0; i < targetLength; i++) {
      const sampledIndex = i * scale;
      const lower = Math.floor(sampledIndex);
      const upper = Math.min(lower + 1, sampled.length - 1);
      const fraction = sampledIndex - lower;

      const interpolated = sampled[lower] * (1 - fraction) + sampled[upper] * fraction;
      result.push(Math.round(interpolated));
    }

    return result;
  }
}
