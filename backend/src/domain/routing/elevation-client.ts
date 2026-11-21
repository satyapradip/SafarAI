import { z } from 'zod';
import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';
import { providerFailureLogFields } from '../../providers/provider-log.js';

export const MIN_PLAUSIBLE_ELEVATION_M = -500;
export const MAX_PLAUSIBLE_ELEVATION_M = 9000;

const elevationResultItemSchema = z.object({
  latitude: z.number().finite().optional(),
  longitude: z.number().finite().optional(),
  elevation: z.number().finite().refine(
    (e) => e >= MIN_PLAUSIBLE_ELEVATION_M && e <= MAX_PLAUSIBLE_ELEVATION_M,
    { message: `elevation must be between ${MIN_PLAUSIBLE_ELEVATION_M}m and ${MAX_PLAUSIBLE_ELEVATION_M}m` }
  ),
});

const elevationResponseSchema = z.object({
  results: z.array(elevationResultItemSchema),
});

export interface ElevationPoint {
  latitude: number;
  longitude: number;
  elevation: number;
}

export interface ElevationCacheEntry {
  elevation: number;
  fetchedAt: number;
  provider: 'open-elevation';
}

export class ElevationClient {
  private static readonly TIMEOUT_MS = 3500;
  public static readonly MAX_POINTS = 100;
  public static readonly MIN_PLAUSIBLE_ELEVATION_M = MIN_PLAUSIBLE_ELEVATION_M;
  public static readonly MAX_PLAUSIBLE_ELEVATION_M = MAX_PLAUSIBLE_ELEVATION_M;
  public static readonly CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
  public static readonly MAX_CACHE_ENTRIES = 5000;
  public static readonly COOLDOWN_MS = 30000; // 30 seconds
  public static readonly CONSECUTIVE_FAILURES_THRESHOLD = 2;
  private static readonly MAX_TRIES = 2;
  private static readonly BACKOFF_MS = 250;

  // In-memory coordinate cache: key -> entry
  private static cache = new Map<string, ElevationCacheEntry>();
  // In-flight deduplication: batch signature -> Promise
  private static inFlight = new Map<string, Promise<number[] | null>>();
  // Circuit breaker state
  private static consecutiveFailures = 0;
  private static cooldownUntil = 0;

  /** Format coordinate pair to 5 decimal places (~1.1 meter resolution). */
  private static coordKey(lon: number, lat: number): string {
    return `${lat.toFixed(5)},${lon.toFixed(5)}`;
  }

  /** Compute unique signature for a batch of coordinates. */
  private static batchSignature(coordinates: [number, number][]): string {
    return coordinates.map(([lon, lat]) => this.coordKey(lon, lat)).join('|');
  }

  /** Clear in-memory cache (primarily for test isolation). */
  public static clearCache(): void {
    this.cache.clear();
    this.inFlight.clear();
  }

  /** Reset circuit breaker state (primarily for test isolation). */
  public static resetCircuitBreaker(): void {
    this.consecutiveFailures = 0;
    this.cooldownUntil = 0;
  }

  /** Inspect cache and circuit breaker state. */
  public static getCacheStats(): { size: number; inFlight: number; inCooldown: boolean } {
    return {
      size: this.cache.size,
      inFlight: this.inFlight.size,
      inCooldown: Date.now() < this.cooldownUntil,
    };
  }

  /** Store an elevation measurement in the in-memory cache. */
  private static setCache(lon: number, lat: number, elevation: number): void {
    if (this.cache.size >= this.MAX_CACHE_ENTRIES) {
      // FIFO eviction
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(this.coordKey(lon, lat), {
      elevation,
      fetchedAt: Date.now(),
      provider: 'open-elevation',
    });
  }

  /** Look up an elevation measurement from cache; returns null if missing or expired. */
  private static getCache(lon: number, lat: number): number | null {
    const key = this.coordKey(lon, lat);
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.fetchedAt > this.CACHE_TTL_MS) {
      this.cache.delete(key);
      return null;
    }
    return entry.elevation;
  }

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

    // Input coordinate validation: finite numbers within terrestrial bounds
    for (let i = 0; i < coordinates.length; i++) {
      const coord = coordinates[i];
      if (!Array.isArray(coord) || coord.length !== 2) {
        logger.warn({ index: i }, 'Elevation coordinate is not a [lon, lat] pair; elevation UNAVAILABLE');
        return null;
      }
      const [lon, lat] = coord;
      if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
        logger.warn({ index: i }, 'Elevation coordinate contains non-finite values; elevation UNAVAILABLE');
        return null;
      }
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        logger.warn({ index: i }, 'Elevation coordinate out of geographical range; elevation UNAVAILABLE');
        return null;
      }
    }

    // Fast-path: Check in-memory cache for all requested points
    const cachedElevations: number[] = [];
    let allCached = true;
    for (const [lon, lat] of coordinates) {
      const cached = this.getCache(lon, lat);
      if (cached !== null) {
        cachedElevations.push(cached);
      } else {
        allCached = false;
        break;
      }
    }
    if (allCached) {
      return cachedElevations;
    }

    // In-flight request deduplication for concurrent identical requests
    const batchKey = this.batchSignature(coordinates);
    const existing = this.inFlight.get(batchKey);
    if (existing) {
      return existing;
    }

    const promise = this.executeFetch(coordinates);
    this.inFlight.set(batchKey, promise);
    try {
      return await promise;
    } finally {
      this.inFlight.delete(batchKey);
    }
  }

  private static async executeFetch(
    coordinates: [number, number][]
  ): Promise<number[] | null> {
    // Check circuit breaker cooldown
    if (Date.now() < this.cooldownUntil) {
      logger.warn(
        { cooldownRemainingMs: Math.max(0, this.cooldownUntil - Date.now()) },
        'Open-Elevation API cooldown active; elevation UNAVAILABLE'
      );
      return null;
    }

    const locations = coordinates.map(([lon, lat]) => ({
      latitude: lat,
      longitude: lon,
    }));

    let tries = 0;
    while (tries < this.MAX_TRIES) {
      tries++;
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
          if (response.status === 429) {
            this.handleFailure(true);
            return null;
          }
          if (response.status >= 500) {
            if (tries < this.MAX_TRIES) {
              await new Promise((resolve) => setTimeout(resolve, this.BACKOFF_MS));
              continue;
            }
            this.handleFailure(false);
            return null;
          }
          // 4xx other than 429 (e.g. 400 Bad Request) is not transient; do not retry
          this.handleFailure(false);
          return null;
        }

        let rawJson: unknown;
        try {
          rawJson = await response.json();
        } catch {
          logger.warn('Open-Elevation API response is not valid JSON; elevation UNAVAILABLE');
          this.handleFailure(false);
          return null;
        }

        const parsed = elevationResponseSchema.safeParse(rawJson);
        if (!parsed.success || parsed.data.results.length !== coordinates.length) {
          // Every requested point needs a valid, measured elevation; a missing one is never filled in.
          logger.warn('Open-Elevation API response is malformed or incomplete; elevation UNAVAILABLE');
          this.handleFailure(false);
          return null;
        }

        // Validate coordinate correspondence if provider returned coordinates
        for (let i = 0; i < parsed.data.results.length; i++) {
          const res = parsed.data.results[i];
          if (res.latitude !== undefined && res.longitude !== undefined) {
            const latDiff = Math.abs(res.latitude - locations[i].latitude);
            const lonDiff = Math.abs(res.longitude - locations[i].longitude);
            if (latDiff > 0.01 || lonDiff > 0.01) {
              logger.warn('Open-Elevation API returned misaligned coordinates; elevation UNAVAILABLE');
              this.handleFailure(false);
              return null;
            }
          }
        }

        // Success: record in cache and reset circuit breaker
        this.consecutiveFailures = 0;
        this.cooldownUntil = 0;

        const elevations = parsed.data.results.map((r, i) => {
          this.setCache(coordinates[i][0], coordinates[i][1], r.elevation);
          return r.elevation;
        });

        return elevations;
      } catch (err: unknown) {
        logger.warn(providerFailureLogFields('open-elevation', err), 'Open-Elevation API timed out or unreachable; elevation UNAVAILABLE');
        if (tries < this.MAX_TRIES) {
          await new Promise((resolve) => setTimeout(resolve, this.BACKOFF_MS));
          continue;
        }
        this.handleFailure(false);
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    return null;
  }

  private static handleFailure(isRateLimited: boolean): void {
    this.consecutiveFailures++;
    if (isRateLimited || this.consecutiveFailures >= this.CONSECUTIVE_FAILURES_THRESHOLD) {
      this.cooldownUntil = Date.now() + this.COOLDOWN_MS;
      logger.warn(
        { consecutiveFailures: this.consecutiveFailures, cooldownMs: this.COOLDOWN_MS },
        'Open-Elevation failure threshold reached; activating cooldown'
      );
    }
  }
}
