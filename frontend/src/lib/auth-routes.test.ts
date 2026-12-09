import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isProtectedRoute, loginHrefFor, postSignInPath, safeNextPath } from './auth-routes';

const code = (rel: string) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

// Regression (browser QA 2026-11-01): a signed-out visitor could open /dashboard and saw the app shell with
// "Welcome to SafarAI" — the frontend had no protected-route handling at all.
describe('protected routes (DEC-062)', () => {
  it.each([
    ['/dashboard', true],
    ['/dashboard/', true],
    ['/battery', true],
    ['/stations/abc-123/book', true],
    ['/stations/bookings', true],
    ['/stations/bookings/', true],
    ['/fleet/battery', true],
    ['/admin/stations/new', true],
    ['/dashboard?x=1', true],
  ])('%s is signed-in only', (path, expected) => {
    expect(isProtectedRoute(path)).toBe(expected);
  });

  it.each(['/', '/login', '/register', '/sos', '/stations', '/stations/abc-123', '/trips/plan', '/routes/planner', '/trips/x', '/dashboards', '/batteryx'])(
    '%s stays public (emergency numbers, guest planning and the charger directory are never gated)',
    (path) => {
      expect(isProtectedRoute(path)).toBe(false);
    }
  );

  it('handles a missing pathname', () => {
    expect(isProtectedRoute(null)).toBe(false);
    expect(isProtectedRoute(undefined)).toBe(false);
  });
});

describe('sign-in return path (no open redirect)', () => {
  it('accepts same-origin paths, keeping the query', () => {
    expect(safeNextPath('/battery')).toBe('/battery');
    expect(safeNextPath('/stations/a/book?date=2026-11-02')).toBe('/stations/a/book?date=2026-11-02');
  });

  it.each([
    '//evil.example.com/x',
    '/\\evil.example.com',
    'https://evil.example.com',
    'javascript:alert(1)',
    '/javascript:alert(1)',
    'evil.example.com',
    '/ok\nLocation: x',
    '',
    '/login',
    '/login?next=/dashboard',
    '/register',
  ])('refuses %j', (value) => {
    expect(safeNextPath(value)).toBeNull();
  });

  it('builds the sign-in link for a protected page', () => {
    expect(loginHrefFor('/battery')).toBe('/login?next=%2Fbattery');
    expect(loginHrefFor('/stations/a/book', '?date=2026-11-02')).toBe('/login?next=%2Fstations%2Fa%2Fbook%3Fdate%3D2026-11-02');
  });

  it('returns to the requested page, or the dashboard when there is none or it is unsafe', () => {
    expect(postSignInPath('?next=%2Fbattery')).toBe('/battery');
    expect(postSignInPath('?next=%2F%2Fevil.example.com')).toBe('/dashboard');
    expect(postSignInPath('')).toBe('/dashboard');
    expect(postSignInPath(null)).toBe('/dashboard');
  });
});

describe('guard wiring', () => {
  it('the app shell renders every page through RequireAuth', () => {
    expect(code('components/shared/AppShell.tsx')).toMatch(/<RequireAuth>\{children\}<\/RequireAuth>/);
  });

  it('RequireAuth renders nothing of a protected page until a user is known, then replaces to sign in', () => {
    const guard = code('components/auth/RequireAuth.tsx');
    expect(guard).toContain('if (!isProtected || user) return <>{children}</>;');
    expect(guard).toContain('router.replace(loginHrefFor(');
  });

  it('sign-in goes to the validated return path, never a raw query value', () => {
    const login = code('app/(auth)/login/page.tsx');
    expect(login.match(/router\.push\(postSignInPath\(window\.location\.search\)\)/g)).toHaveLength(2);
    expect(login).not.toMatch(/router\.push\('\/dashboard'\)/);
  });
});
