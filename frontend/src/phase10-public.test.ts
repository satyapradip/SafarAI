import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mobileNavItems, primaryNavSections } from './lib/navigation';
import { isProtectedRoute } from './lib/auth-routes';
import {
  SOS_RECORD_CONFIRM_BODY,
  SOS_RECORD_EXPLAINER,
  describeGeoPermission,
  formatCoordinatesForSharing,
  type GeoPermissionState,
} from './lib/emergency';

/**
 * Phase 10 (DEC-070): public landing, SOS, guest navigation. Source guards strip comments so explanatory notes do
 * not count; behaviour is unit tested where it is logic.
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('guest navigation', () => {
  it('a guest is offered no sign-in-only destination', () => {
    const items = primaryNavSections(null, false).flatMap((s) => s.items);
    expect(items.map((i) => i.href)).toEqual(['/trips/plan', '/stations', '/sos']);
    expect(items.filter((i) => isProtectedRoute(i.href))).toEqual([]);
  });

  it('a signed-in traveler keeps every destination, with no duplicates', () => {
    const hrefs = primaryNavSections('/trips/abc/live', true).flatMap((s) => s.items.map((i) => i.href));
    expect(hrefs).toContain('/dashboard');
    expect(hrefs).toContain('/profile');
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("a guest's bottom-bar Home is the landing page; SOS stays one tap away for everyone", () => {
    expect(mobileNavItems(false).find((i) => i.key === 'dashboard')?.href).toBe('/');
    expect(mobileNavItems(true).find((i) => i.key === 'dashboard')?.href).toBe('/dashboard');
    for (const signedIn of [true, false]) expect(mobileNavItems(signedIn).map((i) => i.href)).toContain('/sos');
  });

  it('the shell components use the guest-aware model', () => {
    expect(code('components/shared/Sidebar.tsx')).toContain('primaryNavSections(eligibleLiveTripHref(activeTrip, planSession), user !== null)');
    expect(code('components/shared/MobileBottomNav.tsx')).toContain('mobileNavItems(user !== null)');
  });

  it('the obsolete role badge (with its Fleet Manager label) is gone', () => {
    expect(existsSync(join(SRC, 'components/shared/RoleBadge.tsx'))).toBe(false);
  });
});

describe('SOS (helplines first; the incident record notifies nobody and is confirmed)', () => {
  const page = code('app/(dashboard)/sos/page.tsx');
  const quick = code('components/copilot/QuickSOSButton.tsx');

  it('the record explainer and confirmation say nobody is alerted', () => {
    expect(SOS_RECORD_EXPLAINER).toMatch(/time and location on your account for 24 hours/);
    expect(SOS_RECORD_EXPLAINER).toMatch(/Call a helpline directly/);
    expect(SOS_RECORD_CONFIRM_BODY).toMatch(/Nobody will be told/);
    for (const src of [page, quick]) {
      expect(src).toContain('SOS_RECORD_EXPLAINER');
      expect(src).not.toMatch(/Record SOS alert|SOS alert recorded|alert sent/i);
    }
  });

  it('the SOS page posts only from the confirmation dialog', () => {
    const submit = page.slice(page.indexOf('const askToRecord'), page.indexOf('const handleRecordSos'));
    expect(submit).toContain('setConfirmOpen(true)');
    expect(submit).not.toContain('apiClient');
    expect(page).toMatch(/onClick=\{\(\) => void handleRecordSos\(\)\}/);
    expect(page).toContain('<Dialog open={confirmOpen}');
  });

  it('the Live Trip hold opens help only; saving needs a second, confirming press', () => {
    expect(quick).toMatch(/if \(pct >= 100\) openHelpPanel\(\);/);
    expect(quick).toContain('onClick={() => setConfirming(true)}');
    expect(quick).toContain('onClick={() => void saveRecord()}');
    expect(quick).not.toMatch(/AudioContext|playAlertChime/);
  });

  it('helplines come before the location and the record on the page', () => {
    const helplines = page.indexOf('id="helplines-heading"');
    expect(helplines).toBeGreaterThan(0);
    expect(helplines).toBeLessThan(page.indexOf('id="location-heading"'));
    expect(page.indexOf('id="location-heading"')).toBeLessThan(page.indexOf('id="record-heading"'));
  });

  it('shows the real permission state and offers no unsourced safety advice', () => {
    expect(page).toContain('useGeolocationPermission()');
    expect(page).toContain('describeGeoPermission(permission)');
    expect(page).not.toMatch(/Neutral \(N\)|Jump High-Voltage|High-Drain AC|inverter/i);
  });

  it('guests see a sign-in path that returns to SOS, never a disabled dead form', () => {
    expect(page).toContain('data-testid="sos-record-sign-in"');
    expect(page).toContain("href={loginHrefFor('/sos')}");
  });

  it.each<[GeoPermissionState, RegExp]>([
    ['granted', /allowed/],
    ['prompt', /will ask/],
    ['denied', /blocked/],
    ['unsupported', /cannot share/],
    ['unknown', /has not said/],
  ])('permission %s is described', (state, pattern) => {
    expect(describeGeoPermission(state)).toMatch(pattern);
  });

  it('formats coordinates to read out', () => {
    expect(formatCoordinatesForSharing(18.520431, 73.856744)).toBe('18.52043, 73.85674');
  });

  it('the permission hook never requests a position itself', () => {
    const hook = code('lib/use-geolocation-permission.ts');
    expect(hook).toContain("navigator.permissions\n      .query({ name: 'geolocation' })");
    expect(hook).not.toMatch(/getCurrentPosition|watchPosition/);
  });
});

describe('landing claims', () => {
  const files = ['LandingHero', 'LandingSections', 'LandingFooter', 'LandingHeader'].map((n) => code(`components/landing/${n}.tsx`));
  const all = files.join('\n');

  it('promotes no capability without a working source: no weather, no battery health, no "charging stops"', () => {
    expect(all).not.toMatch(/weather/i);
    expect(all).not.toMatch(/battery health|\/battery/i);
    expect(all).not.toMatch(/charging stops\b/i); // candidates are never presented as planned stops
  });

  it('has no partner, network, review or statistics claims', () => {
    expect(all).not.toMatch(/\b(partners?|trusted by|rated|ratings?|reviews|testimonials?)\b|\d+\s?(\+|k\b|users|drivers|stations)/i);
  });

  it('footer and header link only to public pages or sign-in entry points', () => {
    const footer = code('components/landing/LandingFooter.tsx');
    for (const m of footer.matchAll(/href: '([^']+)'/g)) expect(isProtectedRoute(m[1].replace(/#.*$/, '')), m[1]).toBe(false);
    expect(footer).not.toContain("'/routes/planner'");
  });

  it('landing scroll reveals respect reduced motion', () => {
    const styles = code('app/globals.css');
    expect(styles).toMatch(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.section-reveal\s*\{/);
    expect(styles).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?scroll-behavior:\s*auto/);
  });

  it('labels the landing artwork as illustrative and serves a local optimized asset', () => {
    const hero = code('components/landing/LandingHero.tsx');
    for (const name of ['himalayas', 'rajasthan', 'coast']) expect(hero).toContain('assets/drives/' + name + '.webp');
    expect(hero).toContain('alt={item.alt}');
    expect(hero.match(/alt: 'Illustration of/g)).toHaveLength(3);
    expect(hero).toContain('sizes=');
  });
});
