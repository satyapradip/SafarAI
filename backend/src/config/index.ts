import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEV_DATABASE_URL =
  'postgresql://safarai_user:safarai_password@localhost:5432/safarai_db?schema=public';
const DEV_JWT_SECRET = 'safarai-super-secret-access-token-jwt-key-2026';
const DEV_JWT_REFRESH_SECRET = 'safarai-super-secret-refresh-token-jwt-key-2026';

/**
 * A provider base URL (Phase 2): absolute http(s), with no embedded credentials, query string or fragment.
 * Keys travel separately, and a scheme-less value makes fetch fail with an error that echoes the whole
 * request URL, key and coordinates included. Validation errors name the variable only, never its value.
 */
const providerBaseUrl = z
  .string()
  .url()
  .refine((value) => {
    // zod runs this even after `.url()` failed; a thrown ERR_INVALID_URL would carry the value as `input`.
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && !url.search && !url.hash;
  }, 'must be an http(s) URL without credentials, query string or fragment');

/**
 * The Redis connection URL: `redis://` or `rediss://` (credentials allowed, they are part of the URL). Any
 * other text (a CLI command, a bare host) is rejected at startup instead of producing a client that never
 * connects. Validation errors name the variable only, never its value.
 */
const redisUrl = z.string().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === 'redis:' || url.protocol === 'rediss:') && url.hostname !== '';
}, 'must be a redis:// or rediss:// URL');

const optionalFeed=z.preprocess(v=>v===''?undefined:v,providerBaseUrl.refine(v=>v.startsWith('https://')).optional());
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().default(DEV_DATABASE_URL),
  REDIS_URL: redisUrl.default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
  JWT_REFRESH_SECRET: z.string().min(16).default(DEV_JWT_REFRESH_SECRET),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  RECOVERY_SMTP_HOST: z.string().min(1).optional(),
  RECOVERY_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  RECOVERY_SMTP_USER: z.string().min(1).optional(),
  RECOVERY_SMTP_PASSWORD: z.string().min(1).optional(),
  RECOVERY_EMAIL_FROM: z.string().email().optional(),
  RECOVERY_PUBLIC_ORIGIN: z.string().refine((s) => {
    if (!URL.canParse(s)) return false;
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && u.pathname === '/';
  }).optional(),
  // Number of reverse proxies in front of the API whose X-Forwarded-For entry is trusted for the client IP
  // (rate limiting, R1-D). 0 (default) trusts no forwarded header: req.ip is the socket address, so a client
  // cannot choose its own rate-limit key. Set it to the exact hop count of the deployment's proxies.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  // Routing (DEC-048). OSRM is used only when OSRM_API_URL is set explicitly: there is no implicit
  // public-server fallback. Empty = not configured.
  OSRM_API_URL: z.union([z.literal(''), providerBaseUrl]).optional().default(''),
  // Route cache TTL; capped at 30 min (ARCHITECTURE §24).
  ROUTE_CACHE_TTL_SECONDS: z.coerce.number().int().min(1).max(1800).default(1800),
  // Max distance between a returned route's geometry endpoints and the requested origin/destination.
  ROUTE_ENDPOINT_TOLERANCE_METERS: z.coerce.number().positive().default(5000),
  // Hard cap on one route calculation (cache + all provider attempts and retries). RULES §24 targets
  // ~5 s for a fresh route; the cap leaves room for one fallback after a primary timeout.
  ROUTE_DEADLINE_MS: z.coerce.number().int().min(1000).max(30000).default(8000),
  // R1-G5 (D5) planning parameters. Both are documented assumptions, never measurements of a vehicle, and
  // every plan reports where it used them (`vehicleInputs`).
  // Share of a KNOWN rated battery capacity treated as usable (PLANNING_ASSUMPTION).
  USABLE_CAPACITY_FRACTION: z.coerce.number().gt(0.5).max(1).default(0.92),
  // Generic energy consumption used only when the traveler gives none (PLANNING_ESTIMATE). A stored
  // vehicle's consumption is never used: the schema default (0.150) cannot be told from an entered value.
  PLANNING_CONSUMPTION_ESTIMATE_KWH_PER_KM: z.coerce.number().positive().max(1).default(0.145),
  OPEN_ELEVATION_API_URL: providerBaseUrl.default('https://api.open-elevation.com/api/v1/lookup'),
  CHARGING_SYNC_ENABLED: z.enum(['true','false']).default('false'),
  OLA_DISCOVERY_ENABLED: z.enum(['true','false']).default('false'),
  INDIA_DIRECTORY_ENABLED: z.enum(['true','false']).default('false'),
  OSM_OVERPASS_URL: optionalFeed,
  ELEVATION_FALLBACK_URL: optionalFeed,
  OCPI_LOCATIONS_URL: optionalFeed,
  OCPI_TOKEN: z.preprocess(v=>v===''?undefined:v,z.string().trim().min(1).max(2048).regex(/^[!-~]+$/).optional()),
  OPEN_CHARGE_MAP_API_KEY: z.string().optional().default(''),
  OLA_MAPS_API_KEY: z.string().optional().default(''),
  OLA_MAPS_BASE_URL: providerBaseUrl.default('https://api.olamaps.io/routing/v1'),
  OPENWEATHER_API_KEY: z.string().optional().default(''),
  OPENWEATHER_BASE_URL: providerBaseUrl.default('https://api.openweathermap.org/data/2.5'),
  COPILOT_PROVIDER: z.enum(['local', 'mistral']).default('mistral'),
  MISTRAL_MODEL: z.string().trim().default('mistral-small-latest'),
  MISTRAL_API_KEY: z.string().trim().optional(),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  // Explicit opt-in for demo/synthetic behaviour (demo trip ids, seasonal demo weather).
  // OFF by default and refused in production.
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export type AppConfig = z.infer<typeof envSchema>;

const isPlaceholder = (value: string): boolean => value.toLowerCase().startsWith('change-me');

/**
 * Returns the names (never the values) of settings that are not allowed in production
 * because they are the known development defaults or documentation placeholders.
 */
export function findInsecureProductionSettings(cfg: AppConfig): string[] {
  if (cfg.NODE_ENV !== 'production') return [];
  const insecure: string[] = [];
  if (cfg.JWT_SECRET === DEV_JWT_SECRET || isPlaceholder(cfg.JWT_SECRET)) {
    insecure.push('JWT_SECRET');
  }
  if (cfg.JWT_REFRESH_SECRET === DEV_JWT_REFRESH_SECRET || isPlaceholder(cfg.JWT_REFRESH_SECRET)) {
    insecure.push('JWT_REFRESH_SECRET');
  }
  if (cfg.DATABASE_URL === DEV_DATABASE_URL) {
    insecure.push('DATABASE_URL');
  }
  return insecure;
}

export type LoadConfigResult =
  { success: true; config: AppConfig } | { success: false; message: string };

export function loadConfig(env: NodeJS.ProcessEnv): LoadConfigResult {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    return {
      success: false,
      message: `Invalid environment variables configuration: ${names.join(', ')}`,
    };
  }
  if (Boolean(parsed.data.OCPI_TOKEN)!==Boolean(parsed.data.OCPI_LOCATIONS_URL)) {
    return {success:false,message:'Set both OCPI_LOCATIONS_URL and OCPI_TOKEN or omit both.'};
  }
  if (parsed.data.CHARGING_SYNC_ENABLED==='true' && !parsed.data.OPEN_CHARGE_MAP_API_KEY.trim()) {
    return {success:false,message:'CHARGING_SYNC_ENABLED requires OPEN_CHARGE_MAP_API_KEY.'};
  }
  if (parsed.data.OLA_DISCOVERY_ENABLED==='true' && !parsed.data.OLA_MAPS_API_KEY.trim()) {
    return {success:false,message:'OLA_DISCOVERY_ENABLED requires OLA_MAPS_API_KEY.'};
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.DEMO_MODE) {
    return { success: false, message: 'Refusing to start in production with DEMO_MODE enabled' };
  }
  const recovery = parsed.data;
  if ((recovery.RECOVERY_SMTP_HOST || recovery.RECOVERY_EMAIL_FROM || recovery.RECOVERY_PUBLIC_ORIGIN ||
       recovery.RECOVERY_SMTP_USER || recovery.RECOVERY_SMTP_PASSWORD) &&
      (!recovery.RECOVERY_SMTP_HOST || !recovery.RECOVERY_EMAIL_FROM || !recovery.RECOVERY_PUBLIC_ORIGIN ||
       Boolean(recovery.RECOVERY_SMTP_USER) !== Boolean(recovery.RECOVERY_SMTP_PASSWORD))) {
    return { success: false, message: 'Incomplete password recovery mail configuration.' };
  }
  const insecure = findInsecureProductionSettings(parsed.data);
  // Production keeps security state in Redis with no fallback, so its location must be stated, not defaulted.
  if (parsed.data.NODE_ENV === 'production' && !env.REDIS_URL?.trim()) {
    insecure.push('REDIS_URL');
  }
  if (insecure.length > 0) {
    return {
      success: false,
      message: `Refusing to start in production with default or placeholder values for: ${insecure.join(', ')}`,
    };
  }
  return { success: true, config: parsed.data };
}

const loaded = loadConfig(process.env);

if (!loaded.success) {
  console.error(`❌ ${loaded.message}`);
  process.exit(1);
}

export const config = loaded.config;
