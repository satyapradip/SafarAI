import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    // Unit tests must be deterministic and offline: blank provider keys so a developer's
    // local backend/.env can never trigger live provider calls (dotenv does not override these).
    env: {
      GEMINI_API_KEY: '',
      OPENWEATHER_API_KEY: '',
      OLA_MAPS_API_KEY: '',
      // Demo/synthetic behaviour must never leak into tests from a local .env.
      DEMO_MODE: 'false',
    },
  },
});
