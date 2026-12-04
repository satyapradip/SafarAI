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
    const grid = code('components/landing/LandingSections.tsx');
    const planner = code('app/(dashboard)/routes/planner/page.tsx');
    expect(grid).not.toContain('?dest=');
    const presets = [...grid.matchAll(/\/routes\/planner\?preset=([a-z-]+)/g)].map((m) => m[1]);
    for (const id of presets) expect(planner).toContain(`id: '${id}'`);
    // DEC-070: examples open the trip planner with both names as search text (the legacy presets prefill
    // driving conditions nobody entered).
    expect(grid).toContain('href={wizardPrefillHref(r.from, r.to)}');
    expect(planner).toMatch(/PRESET_ROUTES\.find\(\(p\) => p\.id === searchParams\.get\('preset'\)\)/);
  });
});

// DEC-065: the wizard components are replaced by the planner and results components; the same claims rules apply
// to every file of the new journey.
describe('no unsupported guarantees or verification claims on sign-up, in the planner and in trip results', () => {
  it.each([
    'app/(auth)/register/page.tsx',
    'app/trips/plan/page.tsx',
    'components/planner/PlannerParts.tsx',
    'components/planner/PlannerSummary.tsx',
    'app/trips/[id]/page.tsx',
    'components/trip/ConditionsForm.tsx',
    'components/trip/ItinerarySection.tsx',
  ])('%s', (file) => {
    expectAbsent(file, [/guarantee/i, /verified safe/i, /safe-haven/i, /zero (anxiety|battery|compromises)/i, /radar active/i, /Certified/]);
  });

  it('the planner summary shows no assumed vehicle or battery level while they are unset', () => {
    for (const file of ['components/planner/PlannerSummary.tsx', 'app/trips/plan/page.tsx']) {
      expectAbsent(file, ["'Tata Nexon EV Max'", 'POPULAR_EVS', '40.5', '|| 90', "|| 'NORMAL'", 'ARAI']);
    }
    expect(code('components/planner/PlannerSummary.tsx')).toContain('Not entered');
  });

  it('trip results show no itinerary cost, CO2 or safety score', () => {
    for (const file of ['app/trips/[id]/page.tsx', 'components/trip/ItinerarySection.tsx']) {
      expectAbsent(file, ['totalEstimatedCost', 'estimatedCost', 'co2SavedKg', 'safetyScore', 'socExpectedPercent']);
    }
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
