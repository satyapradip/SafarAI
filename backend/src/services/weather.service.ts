import { z } from 'zod';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { ProviderError, providerFailureLogFields } from '../providers/provider-log.js';

/** The OpenWeather 5-day forecast envelope: a non-empty list of timed entries (other fields ignored). */
const openWeatherForecastEnvelopeSchema = z
  .object({
    list: z.array(z.object({ dt_txt: z.string().min(1) }).passthrough()).min(1),
    city: z.object({ name: z.string().optional() }).passthrough().optional(),
  })
  .passthrough();

const finite = z.number().finite();

/** One forecast entry, complete enough to report: every value read below is present and in range. */
const openWeatherForecastEntrySchema = z
  .object({
    dt_txt: z.string().min(1),
    main: z.object({ temp: finite, humidity: finite.min(0).max(100) }).passthrough(),
    weather: z.array(z.object({ main: z.string().min(1), description: z.string() }).passthrough()).min(1),
    wind: z.object({ speed: finite.min(0) }).passthrough(),
    pop: finite.min(0).max(1),
    rain: z.object({ '3h': finite.min(0).optional() }).passthrough().optional(),
  })
  .passthrough();

export interface WeatherCheckpoint {
  latitude: number;
  longitude: number;
  name?: string;
  tempC: number;
  condition: string; // 'Clear' | 'Clouds' | 'Rain' | 'Thunderstorm' | 'Drizzle'
  description: string;
  humidityPercent: number;
  windSpeedKmh: number;
  rainProbabilityPercent: number;
  rainVolumeMm3h?: number;
  timestamp: string;
  isAdverse: boolean; // Rain > 60% or severe weather
  /** Where this checkpoint came from. DEMO_SEASONAL only exists when DEMO_MODE is explicitly enabled. */
  source: 'OPENWEATHER' | 'DEMO_SEASONAL';
}

/**
 * Corridor weather. When no checkpoint could be fetched the report is UNAVAILABLE and carries no
 * condition/temperature/rain values at all: missing weather is never presented as good weather.
 */
export type CorridorWeatherReport =
  | {
      status: 'AVAILABLE';
      checkpoints: WeatherCheckpoint[];
      /** Sampled points for which no forecast could be obtained. */
      unavailableCheckpointCount: number;
      overallCondition: string;
      avgTempC: number;
      maxRainProbabilityPercent: number;
      hasRainWarning: boolean;
      weatherAdvisory?: string;
    }
  | {
      status: 'UNAVAILABLE';
      reason: 'NO_COORDINATES' | 'PROVIDER_UNAVAILABLE';
    };

interface CacheEntry {
  data: WeatherCheckpoint;
  expiresAt: number;
}

export class WeatherService {
  private cache: Map<string, CacheEntry> = new Map();
  private readonly CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes in-memory cache
  private readonly CACHE_MAX_ENTRIES = 256;

  /**
   * Samples coordinates along a travel corridor (max 5 checkpoints) and fetches the forecast
   * for each point. Points without a forecast are counted, never invented.
   */
  public async getCorridorWeather(
    coordinates: Array<{ latitude: number; longitude: number; name?: string }>,
    targetDate?: string
  ): Promise<CorridorWeatherReport> {
    if (!coordinates || coordinates.length === 0) {
      return { status: 'UNAVAILABLE', reason: 'NO_COORDINATES' };
    }

    const sampledPoints = this.sampleCheckpoints(coordinates, 5);
    const checkpoints: WeatherCheckpoint[] = [];
    let unavailableCheckpointCount = 0;

    for (const pt of sampledPoints) {
      const forecast = await this.getPointForecast(pt.latitude, pt.longitude, pt.name, targetDate);
      if (forecast) {
        checkpoints.push(forecast);
      } else {
        unavailableCheckpointCount++;
      }
    }

    if (checkpoints.length === 0) {
      return { status: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' };
    }

    const avgTempC =
      Math.round(
        (checkpoints.reduce((sum, cp) => sum + cp.tempC, 0) / checkpoints.length) * 10
      ) / 10;

    const maxRainProbability = Math.max(...checkpoints.map((cp) => cp.rainProbabilityPercent), 0);
    const hasRainWarning = checkpoints.some((cp) => cp.isAdverse || cp.rainProbabilityPercent > 60);

    const conditions = checkpoints.map((cp) => cp.condition);
    const rainCount = conditions.filter((c) => c === 'Rain' || c === 'Thunderstorm').length;
    let overallCondition = 'Partly Cloudy';
    if (rainCount >= 2) {
      overallCondition = 'Scattered Highway Rain';
    } else if (conditions.every((c) => c === 'Clear')) {
      overallCondition = 'Clear Skies';
    } else if (conditions.some((c) => c === 'Thunderstorm')) {
      overallCondition = 'Thunderstorm Alert';
    }

    let weatherAdvisory: string | undefined;
    if (hasRainWarning) {
      weatherAdvisory =
        'High precipitation probability (>60%) detected along corridor segments. Check conditions before outdoor stops.';
    }

    return {
      status: 'AVAILABLE',
      checkpoints,
      unavailableCheckpointCount,
      overallCondition,
      avgTempC,
      maxRainProbabilityPercent: maxRainProbability,
      hasRainWarning,
      weatherAdvisory,
    };
  }

  /**
   * Fetches weather for a single coordinate using OpenWeather API with in-memory caching.
   * Returns null (UNKNOWN) when the provider is unconfigured or fails. Seasonal demo weather is
   * used only when DEMO_MODE is explicitly enabled.
   */
  public async getPointForecast(
    latitude: number,
    longitude: number,
    name?: string,
    targetDate?: string
  ): Promise<WeatherCheckpoint | null> {
    const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)},${targetDate || 'default'}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.cache.delete(cacheKey);
      if (cached.expiresAt > Date.now()) {
        this.cache.set(cacheKey, cached);
        return cached.data;
      }
    }

    let result: WeatherCheckpoint | null = null;

    if (config.OPENWEATHER_API_KEY) {
      try {
        result = await this.fetchFromOpenWeather(latitude, longitude, name, targetDate);
      } catch (err) {
        // No coordinates and no raw error in logs: a checkpoint lies on the traveler's own route, and a
        // fetch error can echo the request URL with its coordinates and `appid` key (Phase 2).
        logger.warn(providerFailureLogFields('openweather', err), 'OpenWeather API call failed; weather UNKNOWN for this point');
      }
    }

    if (!result && config.DEMO_MODE) {
      result = this.generateSeasonalFallback(latitude, longitude, name, targetDate);
    }

    if (!result) {
      return null;
    }

    if (this.cache.size >= this.CACHE_MAX_ENTRIES && !this.cache.has(cacheKey)) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
    this.cache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + this.CACHE_TTL_MS,
    });

    return result;
  }

  /**
   * Checks if an outdoor location at a given time is subject to rain or adverse weather.
   * Returns null when weather is UNKNOWN.
   */
  public async checkRainAlert(
    latitude: number,
    longitude: number,
    targetDateTime?: string
  ): Promise<{
    willRain: boolean;
    rainProbabilityPercent: number;
    condition: string;
    advisory?: string;
  } | null> {
    const checkpoint = await this.getPointForecast(latitude, longitude, undefined, targetDateTime);
    if (!checkpoint) return null;
    const willRain = checkpoint.rainProbabilityPercent > 60 || checkpoint.condition === 'Rain' || checkpoint.condition === 'Thunderstorm';

    return {
      willRain,
      rainProbabilityPercent: checkpoint.rainProbabilityPercent,
      condition: checkpoint.condition,
      advisory: willRain
        ? `Heavy precipitation (${checkpoint.rainProbabilityPercent}%) expected at ${checkpoint.name || 'corridor stop'}. Swap to indoor activity recommended.`
        : undefined,
    };
  }

  /**
   * Clear in-memory cache (for testing purposes)
   */
  public clearCache(): void {
    this.cache.clear();
  }

  /**
   * Downsamples an array of route coordinates to `maxPoints` equidistant checkpoints
   */
  public sampleCheckpoints<T>(items: T[], maxPoints = 5): T[] {
    if (!items || items.length === 0) return [];
    if (items.length <= maxPoints) return [...items];

    const result: T[] = [];
    const step = (items.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.min(Math.round(i * step), items.length - 1);
      result.push(items[idx]);
    }
    return result;
  }

  private async fetchFromOpenWeather(
    lat: number,
    lon: number,
    name?: string,
    targetDate?: string
  ): Promise<WeatherCheckpoint> {
    const url = `${config.OPENWEATHER_BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${config.OPENWEATHER_API_KEY}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });

    if (!res.ok) {
      throw new ProviderError('openweather', `OpenWeather HTTP ${res.status}`, res.status);
    }

    // Validated at runtime (CLAUDE.md non-negotiable 3): a malformed payload is UNKNOWN weather, never NaN
    // readings or a crash. Failure messages name the problem only, never payload values.
    const envelope = openWeatherForecastEnvelopeSchema.safeParse(await res.json());
    if (!envelope.success) {
      throw new ProviderError('openweather', 'OpenWeather forecast payload failed validation');
    }
    const data = envelope.data;
    const list = data.list;

    // The forecast for the requested date (around midday in India: 06:00 UTC), or the next entry when no
    // date was asked for. A date outside the forecast window is UNKNOWN: another day's forecast is never
    // reported as that date's weather.
    let selected = list[0];
    if (targetDate) {
      const onDate = list.filter((item) => item.dt_txt.startsWith(targetDate));
      if (onDate.length === 0) {
        throw new ProviderError('openweather', 'The requested date is outside the forecast window');
      }
      selected = onDate.find((item) => item.dt_txt.includes(' 06:00')) ?? onDate[0];
    }

    // The selected entry must be complete. An entry without precipitation probability or condition is
    // UNKNOWN, not 0% rain / Clear; another entry is never substituted for it.
    const entry = openWeatherForecastEntrySchema.safeParse(selected);
    if (!entry.success) {
      throw new ProviderError('openweather', 'OpenWeather forecast entry failed validation');
    }
    const forecast = entry.data;
    const primaryWeather = forecast.weather[0];
    const rainProb = Math.round(forecast.pop * 100);
    const cond = primaryWeather.main;
    const isAdverse = rainProb > 60 || cond === 'Rain' || cond === 'Thunderstorm';

    return {
      latitude: lat,
      longitude: lon,
      name: name || data.city?.name || 'Corridor Waypoint',
      tempC: Math.round(forecast.main.temp * 10) / 10,
      condition: cond,
      description: primaryWeather.description,
      humidityPercent: forecast.main.humidity,
      windSpeedKmh: Math.round(forecast.wind.speed * 3.6),
      rainProbabilityPercent: rainProb,
      rainVolumeMm3h: forecast.rain?.['3h'], // undefined = not reported
      timestamp: forecast.dt_txt,
      isAdverse,
      source: 'OPENWEATHER',
    };
  }

  /**
   * DEMO ONLY: deterministic seasonal weather for Indian highways. Never real data; only reachable
   * through getPointForecast when DEMO_MODE is enabled, and labelled source DEMO_SEASONAL.
   */
  public generateSeasonalFallback(
    lat: number,
    lon: number,
    name?: string,
    targetDate?: string
  ): WeatherCheckpoint {
    // Check if location is Western Ghats / Monsoon belt (Lat 15-20, Lon 73-74.5)
    const isWesternGhats = lat >= 15.0 && lat <= 20.0 && lon >= 73.0 && lon <= 74.5;
    // Check if North India Expressway corridor (Delhi-Agra-Jaipur: Lat 26-29, Lon 75-78)
    const isNorthIndia = lat >= 26.0 && lat <= 29.0 && lon >= 75.0 && lon <= 78.5;

    let tempC = 28.5;
    let humidityPercent = 65;
    let condition = 'Partly Cloudy';
    let description = 'Comfortable driving conditions';
    let rainProbabilityPercent = 20;

    if (isWesternGhats) {
      // Western Ghats: cooler hill station elevation, elevated chance of mountain cloud/rain
      tempC = 24.2;
      humidityPercent = 78;
      // High elevation points (e.g. Lonavala/Khandala around 18.7°N) frequently experience sudden rain
      if (lat >= 18.6 && lat <= 18.8) {
        condition = 'Rain';
        description = 'Intermittent ghats rainfall & mist';
        rainProbabilityPercent = 75; // Triggers rain-swap logic for mountain viewpoints
      } else {
        condition = 'Clouds';
        description = 'Overcast hill terrain';
        rainProbabilityPercent = 40;
      }
    } else if (isNorthIndia) {
      tempC = 33.0;
      humidityPercent = 45;
      condition = 'Clear';
      description = 'Warm, dry expressway stretch';
      rainProbabilityPercent = 10;
    }

    const isAdverse = rainProbabilityPercent > 60 || condition === 'Rain' || condition === 'Thunderstorm';

    return {
      latitude: lat,
      longitude: lon,
      name: name || 'Highway Corridor Checkpoint',
      tempC,
      condition,
      description,
      humidityPercent,
      windSpeedKmh: 18,
      rainProbabilityPercent,
      rainVolumeMm3h: isAdverse ? 12.5 : 0,
      timestamp: targetDate ? `${targetDate} 12:00:00` : new Date().toISOString(),
      isAdverse,
      source: 'DEMO_SEASONAL',
    };
  }
}

export const weatherService = new WeatherService();
