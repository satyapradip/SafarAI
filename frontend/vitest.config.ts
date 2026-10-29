import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit and source-guard tests for frontend logic. Component rendering (Testing Library) and E2E
// (Playwright) are added in the R2 frontend-foundation checkpoint.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', '.next'],
  },
});
