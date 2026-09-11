import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().default('postgresql://safarai_user:safarai_password@localhost:5432/safarai_db?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(16).default('safarai-super-secret-access-token-jwt-key-2026'),
  JWT_REFRESH_SECRET: z.string().min(16).default('safarai-super-secret-refresh-token-jwt-key-2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  OSRM_API_URL: z.string().default('https://router.project-osrm.org'),
  OPEN_ELEVATION_API_URL: z.string().default('https://api.open-elevation.com/api/v1/lookup'),
  OPEN_CHARGE_MAP_API_KEY: z.string().optional().default(''),
  OLA_MAPS_API_KEY: z.string().optional().default(''),
  OLA_MAPS_BASE_URL: z.string().default('https://api.olamaps.io/routing/v1'),
  OPENWEATHER_API_KEY: z.string().optional().default(''),
  OPENWEATHER_BASE_URL: z.string().default('https://api.openweathermap.org/data/2.5'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables configuration:', parsed.error.format());
  process.exit(1);
}

export const config = parsed.data;
