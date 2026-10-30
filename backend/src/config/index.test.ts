import { describe, expect, it } from 'vitest';
import { loadConfig } from './index.js';
import { credentialUrl } from '../middleware/__fixtures__/dummy-credentials.js';

const strongEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://app:not-the-dev-password@db.internal:5432/app',
  JWT_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
} as NodeJS.ProcessEnv;

describe('loadConfig production fail-fast', () => {
  it('rejects a production env that relies on development defaults, naming variables only', () => {
    const result = loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.message).toContain('JWT_SECRET');
    expect(result.message).toContain('JWT_REFRESH_SECRET');
    expect(result.message).toContain('DATABASE_URL');
    expect(result.message).not.toMatch(/safarai-super-secret|safarai_password/);
  });

  it('rejects change-me placeholder secrets in production', () => {
    const result = loadConfig({
      ...strongEnv,
      JWT_SECRET: 'change-me-generate-a-random-secret-of-32-chars-or-more',
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.message).toContain('JWT_SECRET');
    expect(result.message).not.toContain('change-me');
  });

  it('accepts explicit non-default production settings', () => {
    const result = loadConfig(strongEnv);
    expect(result.success).toBe(true);
  });

  it('keeps development and test behaviour unchanged (defaults allowed)', () => {
    expect(loadConfig({ NODE_ENV: 'development' } as NodeJS.ProcessEnv).success).toBe(true);
    expect(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).success).toBe(true);
  });

  it('keeps DEMO_MODE off by default', () => {
    const result = loadConfig({ NODE_ENV: 'development' } as NodeJS.ProcessEnv);
    expect(result.success && result.config.DEMO_MODE).toBe(false);
  });

  it('enables DEMO_MODE only on an explicit opt-in outside production', () => {
    const result = loadConfig({ NODE_ENV: 'development', DEMO_MODE: 'true' } as NodeJS.ProcessEnv);
    expect(result.success && result.config.DEMO_MODE).toBe(true);
    expect(loadConfig({ NODE_ENV: 'development', DEMO_MODE: 'yes' } as NodeJS.ProcessEnv).success).toBe(false);
  });

  it('refuses to start in production with DEMO_MODE enabled', () => {
    const result = loadConfig({ ...strongEnv, DEMO_MODE: 'true' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.message).toContain('DEMO_MODE');
  });

  it('reports invalid values by variable name only', () => {
    const result = loadConfig({ NODE_ENV: 'staging' } as NodeJS.ProcessEnv);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.message).toContain('NODE_ENV');
    expect(result.message).not.toContain('staging');
  });
});

// Phase 2: a malformed provider base URL is refused at startup. Before, a scheme-less OPENWEATHER_BASE_URL
// made every fetch fail with `Failed to parse URL from <url>` — the full URL, `appid` key and coordinates
// included — and that error was logged. All values below are dummies.
describe('provider base URL validation', () => {
  const VARIABLES = ['OPENWEATHER_BASE_URL', 'OLA_MAPS_BASE_URL', 'OPEN_ELEVATION_API_URL', 'OSRM_API_URL'];

  it('accepts the defaults and an unset OSRM_API_URL', () => {
    const result = loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.config.OPENWEATHER_BASE_URL).toBe('https://api.openweathermap.org/data/2.5');
    expect(result.config.OSRM_API_URL).toBe('');
  });

  it.each(VARIABLES)('accepts a plain https URL for %s', (name) => {
    expect(loadConfig({ NODE_ENV: 'test', [name]: 'https://provider.example.test/v1' } as NodeJS.ProcessEnv).success).toBe(true);
  });

  it.each(
    VARIABLES.flatMap((name) => [
      [name, 'api.provider.example.test/data/2.5'],
      [name, 'ftp://provider.example.test/v1'],
      [name, credentialUrl('https', 'dummy-user', 'dummy-pass', 'provider.example.test/v1')],
      [name, 'https://provider.example.test/v1?appid=DUMMY_APPID'],
      [name, 'https://provider.example.test/v1#DUMMY_FRAGMENT'],
    ])
  )('rejects %s=%s, naming the variable but never echoing the value', (name, value) => {
    const result = loadConfig({ NODE_ENV: 'test', [name]: value } as NodeJS.ProcessEnv);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.message).toContain(name);
    expect(result.message).not.toMatch(/provider\.example|DUMMY|dummy-pass/);
  });
});
