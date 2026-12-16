import { defineConfig } from 'vitest/config';

// Database-backed tests run only on an explicit opt-in from the shell (SAFARAI_INTEGRATION_DB=1, the
// convention of db/target-guard.ts). Read here, before dotenv runs, so a value in backend/.env can never
// opt in.
const integrationDbOptIn = process.env.SAFARAI_INTEGRATION_DB === '1';

// Without the opt-in, pin the database to a dead loopback address (port 1, refused at once). dotenv does
// not override variables that are already set, so a DATABASE_URL in backend/.env (e.g. the shared Neon
// database) can never be reached by an ordinary test run.
const DB_DISABLED_URL = 'postgresql://db-disabled@127.0.0.1:1/safarai_tests_db_disabled';
const databaseEnv: Record<string, string> = integrationDbOptIn
  ? {}
  : { DATABASE_URL: DB_DISABLED_URL, DIRECT_URL: DB_DISABLED_URL, SAFARAI_INTEGRATION_DB: '' };

// The same for Redis: a valid URL on a dead loopback port, so a REDIS_URL in backend/.env (a shared or
// remote Redis) is never contacted by a test run. Tests that need Redis behaviour use a test double.
const REDIS_DISABLED_URL = 'redis://127.0.0.1:1';

export default defineConfig({
  test: {
    environment: 'node',
    // Child processes instead of worker threads: with threads the run intermittently ended in a native
    // segmentation fault on Windows / Node 24 after the tests had passed (native modules in workers).
    pool: 'forks',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    // Unit tests must be deterministic and offline: blank provider keys so a developer's
    // local backend/.env can never trigger live provider calls (dotenv does not override these).
    env: {
      GEMINI_API_KEY: '',
      OPENWEATHER_API_KEY: '',
      OLA_MAPS_API_KEY: '',
      OPEN_CHARGE_MAP_API_KEY: '',
      OLA_DISCOVERY_ENABLED:'false',CHARGING_SYNC_ENABLED:'false',
      OCPI_TOKEN:'',OCPI_LOCATIONS_URL:'',OSM_OVERPASS_URL:'',ELEVATION_FALLBACK_URL:'',
      // Demo/synthetic behaviour must never leak into tests from a local .env.
      DEMO_MODE: 'false',
      REDIS_URL: REDIS_DISABLED_URL,
      ...databaseEnv,
    },
  },
});
