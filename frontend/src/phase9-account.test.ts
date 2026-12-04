import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { isNavItemActive, primaryNavSections } from './lib/navigation';
import { isProtectedRoute } from './lib/auth-routes';
import { accountLoadFailure } from './lib/account-errors';
import { ApiError } from './lib/api-client';

/**
 * Phase 9 (DEC-069): Vehicles (in /profile), Battery, My Trips, Profile. Behaviour is unit tested in
 * lib/{vehicles,battery-view,trip-history,profile}.test.ts; these are source guards for wiring and for data the
 * pages must never show (comments stripped, so explanatory notes do not count).
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

const PAGES = {
  battery: 'app/(dashboard)/battery/page.tsx',
  batteryPanels: 'components/battery/BatteryPanels.tsx',
  trips: 'components/trips/TripHistory.tsx',
  profile: 'app/(dashboard)/profile/page.tsx',
  vehicles: 'components/profile/VehicleList.tsx',
};

describe('navigation and access', () => {
  it('lists My trips and Profile; My trips is active only on /trips itself', () => {
    const items = primaryNavSections(null).flatMap((s) => s.items);
    const trips = items.find((i) => i.key === 'trips')!;
    expect(trips.href).toBe('/trips');
    expect(items.find((i) => i.key === 'profile')?.href).toBe('/profile');
    expect(isNavItemActive('/trips', trips)).toBe(true);
    expect(isNavItemActive('/trips/plan', trips)).toBe(false);
    expect(isNavItemActive('/trips/abc/live', trips)).toBe(false);
  });

  it.each([
    ['/trips', true],
    ['/trips/', true],
    ['/profile', true],
    ['/battery', true],
    ['/trips/plan', false],
    ['/trips/abc', false],
    ['/trips/abc/live', false],
  ])('%s protected: %s', (path, expected) => {
    expect(isProtectedRoute(path)).toBe(expected);
  });

  it('the header identity opens the profile', () => {
    expect(code('components/shared/Navbar.tsx')).toContain('href="/profile"');
  });
});

describe('every account read is keyed by the signed-in user and fails visibly', () => {
  it.each(Object.entries({ battery: PAGES.battery, trips: PAGES.trips, profile: PAGES.profile }))('%s', (_, file) => {
    const src = code(file);
    expect(src).toMatch(/queryKey: \['account', userId,/);
    expect(src).toContain('enabled: userId !== null');
    expect(src).toContain('<AccountLoadError');
  });

  it('an expired session asks for sign-in; other failures are retryable', () => {
    expect(accountLoadFailure(new ApiError('SESSION_EXPIRED', 401, 'x'))).toBe('SESSION_EXPIRED');
    expect(accountLoadFailure(new ApiError('UNAUTHORIZED', 401, 'x'))).toBe('SESSION_EXPIRED');
    expect(accountLoadFailure(new ApiError('NETWORK_ERROR', 0, 'x'))).toBe('OFFLINE');
    expect(accountLoadFailure(new ApiError('VEHICLES_UNAVAILABLE', 503, 'x'))).toBe('FAILED');
    expect(accountLoadFailure(new Error('x'))).toBe('FAILED');
    const error = code('components/account/AccountLoadError.tsx');
    expect(error).toContain('Sign in again');
    expect(error).toContain('logout()');
  });
});

describe('no fabricated or unsupported data', () => {
  it('battery: no remaining-lifetime projection, rule tips, live SOC or legacy demo widgets', () => {
    for (const file of [PAGES.battery, PAGES.batteryPanels]) {
      const src = code(file);
      expect(src, file).not.toMatch(/estimatedRemainingLifetimeKm|actionableTips|fastChargeRatioPercent|currentSocPercent/);
      expect(src, file).not.toMatch(/AiBatteryCoach|DcfcSimulator/);
    }
    expect(code(PAGES.batteryPanels)).toContain('data-testid="battery-live-unavailable"');
  });

  it('vehicles: defaulted properties are never rendered as values', () => {
    for (const file of [PAGES.vehicles, PAGES.profile]) {
      expect(code(file), file).not.toMatch(/usableCapacityKwh|currentSocPercent|preferredConnector|baseConsumptionKwhKm|odometerKm/);
    }
  });

  it('trips: no cost, savings or CO2 figures', () => {
    expect(code(PAGES.trips)).not.toMatch(/costIncurred|iceCostBaseline|netFinancialSavings|co2SavedKg/);
  });

  it('profile supports a scoped name update and retains sign-out', () => {
    const src = code(PAGES.profile);
    expect(src).toContain('<ProfileNameForm');
    expect(src).not.toMatch(/Change password|Delete account|Export data/i);
    expect(code('components/profile/AccountSetupForms.tsx')).toContain("'/auth/me', { method: 'PATCH'");
    expect(src).toContain("apiClient<UserDto>('/auth/me')");
    expect(src).toContain('await logout()');
  });

  it('connects vehicle writes and confirmation to the owner profile', () => {
    const profile = code(PAGES.profile);
    expect(profile).toContain('vehicle.userId === userId');
    expect(profile).toContain('<RemoveVehicleForm');
    expect(code(PAGES.vehicles)).toMatch(/Add vehicle[\s\S]+Edit vehicle[\s\S]+Remove vehicle/);
    const forms = code('components/profile/AccountSetupForms.tsx');
    expect(forms).toContain("method: vehicle ? 'PATCH' : 'POST'");
    expect(forms).toContain("method: 'DELETE'");
  });
});
