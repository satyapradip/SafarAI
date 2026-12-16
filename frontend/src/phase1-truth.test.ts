import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Phase 1 frontend truth and safety fixes: source guards for page wiring that the logic tests in lib/
// cannot reach (no component rendering in this suite). Comments are stripped so they cannot satisfy or
// break a guard.

const SRC = fileURLToPath(new URL('.', import.meta.url));

function code(relPath: string): string {
  const raw = readFileSync(join(SRC, relPath), 'utf8');
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('place coordinates', () => {
  it.each(['lib/olamaps.ts', 'lib/geocoding.ts'])('%s has no zero, default-point or default-region fallback', (rel) => {
    const src = code(rel);
    expect(src).not.toMatch(/\|\|\s*0\s*\)/);
    expect(src).not.toMatch(/78\.9629\s*,\s*20\.5937/);
    expect(src).not.toMatch(/\|\|\s*'India'|:\s*'India'/);
    expect(src).not.toMatch(/\|\|\s*query\b/);
  });

  it('the route planner refuses a place without valid coordinates, from search and from a map click', () => {
    const planner = code('app/(dashboard)/routes/planner/page.tsx');
    expect(planner).toMatch(/if \(!isValidLatLng\(hub\)\) return;/);
    expect(planner).toMatch(/if \(!isValidLatLng\(coords\)\) return;/);
  });
});

describe('route planner navigation', () => {
  const planner = code('app/(dashboard)/routes/planner/page.tsx');

  it('has no placeholder trip ids', () => {
    expect(planner).not.toMatch(/\|\|\s*'plan-corridor'|\|\|\s*'active'/);
    expect(planner).not.toContain('/trips/plan-corridor');
    expect(planner).not.toContain('/trips/active');
  });

  it('builds its links only through the session-checked helpers', () => {
    expect(planner).toMatch(/plannerItineraryHref\(intentSessionId, origin, destination\)/);
    expect(planner).toMatch(/plannerLiveHref\(intentSessionId, origin, destination, plan\)/);
    expect(planner).toContain('PLANNER_SESSION_REQUIRED');
  });
});

describe('wizard drive-time honesty', () => {
  it('the setup page computes no duration from an assumed speed and has no distance floor', () => {
    const page = code('app/trips/plan/page.tsx');
    expect(page).not.toMatch(/\/\s*60\)\s*\*\s*60/);
    expect(page).not.toMatch(/Math\.max\(10/);
    expect(page).not.toContain('durationMinutesEstimated');
    expect(page).toContain("'/routes/estimate'");
    expect(page).toContain('JSON.stringify(preview)');
    expect(page).not.toMatch(/roughRoadDistanceKm\(|greatCircleKm\(|estimateRouteCost\(/);
    expect(code('components/trip/RouteCostEstimate.tsx')).toContain("'/routes/estimate'");
  });

  // DEC-065: the wizard's route step and summary card are replaced by the planner summary.
  it.each(['components/planner/PlannerSummary.tsx'])(
    '%s labels the distance as a rough estimate and shows no invented drive time',
    (rel) => {
      const src = code(rel);
      expect(src).not.toMatch(/Drive Time:|highway drive|Estimated Highway Corridor|durationMinutesEstimated/);
      expect(src).toContain('ROUGH_DISTANCE_LABEL');
      expect(src).toContain('ROUGH_DISTANCE_EXPLANATION');
      expect(src).toContain('DRIVE_TIME_UNKNOWN');
      // The factor is stated only through the shared constant, never retyped.
      expect(src).not.toMatch(/×\s*1\.25/);
    }
  );
});

describe('product claims', () => {
  it('the site metadata claims no charger booking or roadside assistance', () => {
    const layout = code('app/layout.tsx');
    expect(layout).not.toMatch(/charger booking|multi-network|roadside assistance/i);
  });
});

describe('developer preview links', () => {
  it.each(['components/shared/Sidebar.tsx', 'components/landing/LandingFooter.tsx'])(
    '%s does not link to the 404 preview',
    (rel) => {
      const src = code(rel);
      expect(src).not.toMatch(/href[=:]\s*["'{]?\s*["']\/404["']/);
      expect(src).not.toMatch(/404 Preview|Lost Horizon \(404\)|404 Lost Horizon/);
    }
  );
});

describe('SOS location transparency', () => {
  it('the SOS page keeps the fix metadata, shows its age and accuracy, and shows the recorded location', () => {
    const page = code('app/(dashboard)/sos/page.tsx');
    expect(page).toContain('deviceFixFromPosition(pos)');
    expect(page).toContain('describeLocationFix(locationFix, nowMs)');
    expect(page).toContain('describeRecordedLocation(recordedIncident)');
    expect(page).toContain('SOS_LOCATION_SENT_NOTE');
    expect(page).not.toMatch(/gpsCoords/);
  });

  it('the Live Trip SOS control receives the fix time and accuracy', () => {
    const live = code('app/trips/[id]/live/page.tsx');
    expect(live).toMatch(/timestamp: Number\.isFinite\(pos\.timestamp\) \? pos\.timestamp : null/);
    expect(live).toContain('<QuickSOSButton currentLocation={sosLocationFix}');
  });

  it('the quick SOS control shows age and accuracy, and the recorded location once recorded', () => {
    const quick = code('components/copilot/QuickSOSButton.tsx');
    expect(quick).toContain('currentLocation: DeviceLocationFix | null');
    expect(quick).toContain('describeLocationFix(currentLocation, nowMs)');
    expect(quick).toContain('describeRecordedLocation(incident)');
    expect(quick).toContain('SOS_LOCATION_SENT_NOTE');
  });

  it('the quick SOS control keeps the sent fix quality after recording, from the clock at send time', () => {
    const quick = code('components/copilot/QuickSOSButton.tsx');
    // The quality is captured from the same fix and time the request uses...
    // DEC-070: the hold only opens the help panel; the record is saved later, after confirmation.
    expect(quick).toMatch(/const sentAtMs = Date\.now\(\);\s*setNowMs\(sentAtMs\);\s*setSentFix\(describeFixWhenSent\(currentLocation, sentAtMs\)\);/);
    const openPanel = quick.slice(quick.indexOf('const openHelpPanel'), quick.indexOf('const saveRecord'));
    expect(openPanel).toContain('setIsModalOpen(true)');
    expect(openPanel).not.toContain('apiClient');
    expect(quick).toContain('setSentFix(describeFixWhenSent(currentLocation, sentAtMs))');
    // ...and rendered once an incident exists, instead of being hidden.
    expect(quick).toMatch(/\{incident && sentFix && \(/);
    expect(quick).toContain('{sentFix.detail}');
    expect(quick).toContain('{sentFix.warning}');
    // No update instruction where there is no update control.
    expect(quick).not.toContain('SOS_FIX_UPDATE_HINT');
  });

  it('only the SOS page, which has an update control, shows the update hint', () => {
    expect(code('app/(dashboard)/sos/page.tsx')).toMatch(/fixDescription\.state === 'STALE' && ` \$\{SOS_FIX_UPDATE_HINT\}`/);
  });
});

describe('removed unused components', () => {
  it.each(['components/copilot/TelemetryGauge.tsx', 'components/shared/DemoAccountSwitcher.tsx'])('%s is gone', (rel) => {
    expect(existsSync(join(SRC, rel))).toBe(false);
  });
});
