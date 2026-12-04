import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isProtectedRoute, loginHrefFor, postSignInPath, safeNextPath } from './lib/auth-routes';
import { MOBILE_NAV_ITEMS, mobileNavItems, primaryNavSections } from './lib/navigation';

/**
 * Phase A, Slice 2 regression suite: guarantees `/` and `/dashboard` have unique,
 * non-colliding Next.js App Router owners, documented auth boundaries, and no redirect loops.
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));
const APP = join(SRC, 'app');

const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function walkPages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walkPages(full);
    return name === 'page.tsx' ? [full] : [];
  });
}

function toUrlPath(pageFile: string): string {
  const segments = relative(APP, pageFile)
    .split(sep)
    .slice(0, -1)
    .filter((s) => !/^\(.*\)$/.test(s));
  return '/' + segments.join('/');
}

describe('Next.js App Router route uniqueness (root route collision fix)', () => {
  const pageFiles = walkPages(APP);
  const urlMap = new Map<string, string[]>();
  for (const file of pageFiles) {
    const url = toUrlPath(file);
    const rel = relative(SRC, file).split(sep).join('/');
    urlMap.set(url, [...(urlMap.get(url) ?? []), rel]);
  }

  it('has zero duplicate URL paths across all app/**/page.tsx files', () => {
    const duplicates = [...urlMap.entries()].filter(([, files]) => files.length > 1);
    expect(duplicates).toEqual([]);
  });

  it('removes the colliding app/(dashboard)/page.tsx file', () => {
    expect(existsSync(join(APP, '(dashboard)', 'page.tsx'))).toBe(false);
  });

  it('gives `/` exclusively to app/page.tsx (RootLandingPage)', () => {
    expect(urlMap.get('/')).toEqual(['app/page.tsx']);
    const landing = code('app/page.tsx');
    expect(landing).toContain('export default function RootLandingPage()');
    expect(landing).toContain('<LandingHeader />');
    expect(landing).toContain('<LandingHero />');
    expect(landing).toContain('<LandingFooter />');
    expect(landing).not.toMatch(/redirect\(/);
  });

  it('gives `/dashboard` exclusively to app/(dashboard)/dashboard/page.tsx', () => {
    expect(urlMap.get('/dashboard')).toEqual(['app/(dashboard)/dashboard/page.tsx']);
    const dashboard = code('app/(dashboard)/dashboard/page.tsx');
    expect(dashboard).toContain('export default function DashboardPage()');
  });
});

describe('Authentication, logout, and redirect boundaries for `/` and `/dashboard`', () => {
  it('keeps `/` public and gates `/dashboard` behind sign-in', () => {
    expect(isProtectedRoute('/')).toBe(false);
    expect(isProtectedRoute('/dashboard')).toBe(true);
    expect(loginHrefFor('/dashboard')).toBe('/login?next=%2Fdashboard');
  });

  it('AppShell wraps (dashboard) routes in RequireAuth which hides content until authenticated', () => {
    expect(code('app/(dashboard)/layout.tsx')).toContain('<AppShell>{children}</AppShell>');
    expect(code('components/shared/AppShell.tsx')).toContain('<RequireAuth>{children}</RequireAuth>');
    const requireAuth = code('components/auth/RequireAuth.tsx');
    expect(requireAuth).toContain('if (!isProtected || user) return <>{children}</>;');
    expect(requireAuth).toContain('router.replace(loginHrefFor(');
  });

  it('login and register redirect to `/dashboard` (or validated `next` path) without redirect loops', () => {
    expect(postSignInPath('')).toBe('/dashboard');
    expect(postSignInPath('?next=%2Fdashboard')).toBe('/dashboard');
    expect(postSignInPath('?next=%2Fprofile')).toBe('/profile');
    expect(safeNextPath('/login')).toBeNull();
    expect(safeNextPath('/register')).toBeNull();
    expect(code('app/(auth)/login/page.tsx')).toContain('postSignInPath(window.location.search)');
    expect(code('app/(auth)/register/page.tsx')).toContain("router.push('/dashboard')");
    expect(code('app/(auth)/register/page.tsx')).toContain("router.push('/login')");
  });

  it('logout clears session and user synchronously so stale dashboard content cannot remain visible', () => {
    const authProvider = code('providers/AuthProvider.tsx');
    const changeSession = authProvider.slice(authProvider.indexOf('const changeSession'), authProvider.indexOf('const fetchCurrentUser'));
    const logoutStart = authProvider.indexOf('const logout = async');
    const logoutBody = authProvider.slice(logoutStart, authProvider.indexOf('const switchDemoRole'));
    expect(changeSession).toContain('endSession();');
    expect(changeSession).toContain('queryClient.clear();');
    expect(changeSession).toContain('setUser(null);');
    expect(logoutBody).toContain('changeSession();');
    expect(logoutBody.indexOf('changeSession()')).toBeLessThan(logoutBody.indexOf("apiClient('/auth/logout'"));

    const dashboard = code('app/(dashboard)/dashboard/page.tsx');
    expect(dashboard).toContain("queryKey: ['dashboard', userId, 'vehicles']");
    expect(dashboard).toContain("queryKey: ['dashboard', userId, 'trips']");
    expect(dashboard).toContain('enabled: userId !== null');
  });

  it('internal navigation and landing header point to canonical `/` and `/dashboard` routes', () => {
    const signedInSidebarHrefs = primaryNavSections(null, true).flatMap((s) => s.items.map((i) => i.href));
    expect(signedInSidebarHrefs).toContain('/dashboard');
    expect(MOBILE_NAV_ITEMS.find((i) => i.key === 'dashboard')?.href).toBe('/dashboard');
    expect(mobileNavItems(false).find((i) => i.key === 'dashboard')?.href).toBe('/');
    expect(code('components/landing/LandingHeader.tsx')).toContain("href: '/dashboard'");
    expect(code('components/landing/LandingHeader.tsx')).toContain("href: '/login'");
  });
});
