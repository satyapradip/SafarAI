import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

/**
 * Frontend release audit guards (R1 release audit). Each test pins one defect confirmed in the browser so it
 * cannot return. Sources are read with comments stripped, as in r0-containment.test.ts.
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));

function code(relPath: string): string {
  const raw = readFileSync(join(SRC, relPath), 'utf8');
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function expectAbsent(relPath: string, markers: Array<string | RegExp>) {
  const text = code(relPath);
  for (const marker of markers) {
    if (typeof marker === 'string') {
      expect(text, `${relPath} must not contain "${marker}"`).not.toContain(marker);
    } else {
      expect(text, `${relPath} must not match ${marker}`).not.toMatch(marker);
    }
  }
}

describe('demo sign-in is a development convenience only (DOCS/PAGES.md §8)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is disabled, with no seed password, in a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const demo = await import('./lib/demo-access');
    expect(demo.DEMO_SIGN_IN_ENABLED).toBe(false);
    expect(demo.DEMO_SEED_PASSWORD).toBeNull();
  });

  it('is available outside production', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();
    const demo = await import('./lib/demo-access');
    expect(demo.DEMO_SIGN_IN_ENABLED).toBe(true);
    expect(demo.DEMO_SEED_PASSWORD).not.toBeNull();
  });

  it('the login page renders the demo card only behind the flag, and login has no default password', () => {
    const login = code('app/(auth)/login/page.tsx');
    expect(login).toMatch(/\{DEMO_SIGN_IN_ENABLED && \(/);
    expectAbsent('app/(auth)/login/page.tsx', ['Preloaded with', 'Demo Explorer', 'Forgot password?']);
    expectAbsent('providers/AuthProvider.tsx', ['Password123!', /password = '/]);
    expect(code('providers/AuthProvider.tsx')).toMatch(/login: \(email: string, password: string\)/);
  });
});

describe('landing corridor links open the corridor that was clicked', () => {
  it('links only to planner presets that exist, otherwise to the trip wizard', () => {
    const grid = code('components/landing/ScenicCorridorsGrid.tsx');
    const planner = code('app/(dashboard)/routes/planner/page.tsx');
    expect(grid).not.toContain('?dest=');
    const presets = [...grid.matchAll(/\/routes\/planner\?preset=([a-z-]+)/g)].map((m) => m[1]);
    expect(presets.length).toBeGreaterThan(0);
    for (const id of presets) expect(planner).toContain(`id: '${id}'`);
    expect(planner).toMatch(/PRESET_ROUTES\.find\(\(p\) => p\.id === searchParams\.get\('preset'\)\)/);
  });
});

describe('no unsupported guarantees or verification claims on sign-up and in the trip wizard', () => {
  it.each([
    'app/(auth)/register/page.tsx',
    'components/wizard/ModeSelectorCard.tsx',
    'components/wizard/TouristParamSelector.tsx',
    'components/wizard/StepBudgetFood.tsx',
    'components/wizard/WizardSummaryCard.tsx',
  ])('%s', (file) => {
    expectAbsent(file, [/guarantee/i, /verified safe/i, /safe-haven/i, /zero (anxiety|battery|compromises)/i, /radar active/i, /Certified/]);
  });

  it('the wizard summary shows no assumed vehicle or SOC while they are unset', () => {
    expectAbsent('components/wizard/WizardSummaryCard.tsx', ["'Tata Nexon EV Max'", '|| 90', "|| 'NORMAL'"]);
    expect(code('components/wizard/WizardSummaryCard.tsx')).toContain('summary-ev-facts-missing');
  });
});

describe('status and operator surfaces claim nothing they do not measure', () => {
  it('the sidebar does not state a connection it never checks', () => {
    expectAbsent('components/shared/Sidebar.tsx', ['Connected']);
  });

  it('the station admin console shows only the operator\'s stations and no invented KPIs', () => {
    expectAbsent('app/(dashboard)/admin/stations/page.tsx', [
      "apiClient<ChargingStationDto[]>('/stations')",
      '99.8%',
      'Zero Fault Alerts',
      '100% CCS2',
      'Western Corridor',
      'Socket.io real-time broadcast',
    ]);
    expect(code('app/(dashboard)/admin/stations/page.tsx')).toContain("st.maxPowerKw === null ? 'Not reported'");
  });

  it('the fleet page links to no missing route', () => {
    expectAbsent('app/(dashboard)/fleet/battery/page.tsx', ['href="/fleet"']);
  });
});

describe('Live Trip without a loadable trip', () => {
  it('keeps the load error and shows no empty cockpit (DOCS/PAGES.md §6.7)', () => {
    const live = code('app/trips/[id]/live/page.tsx');
    expect(live).not.toContain('return null as unknown as TripItineraryResponse');
    expect(live).toMatch(/isError: tripUnavailable/);
    expect(live).toContain('live-trip-unavailable');
  });
});
