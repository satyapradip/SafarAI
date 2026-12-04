import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import { isFullBleedRoute, isNavItemActive, MOBILE_NAV_ITEMS, primaryNavSections, usesAppShell } from './lib/navigation';

// Phase 2 step 3 (DEC-057): the application shell. Navigation logic is unit-tested; wiring is covered by source
// guards (no component rendering in this suite) and browser QA.

const SRC = fileURLToPath(new URL('.', import.meta.url));
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Routes of app/ (route groups removed, dynamic segments kept as [x]). */
const ROUTES = walk(join(SRC, 'app'))
  .filter((f) => f.endsWith(`${sep}page.tsx`))
  .map((f) => relative(join(SRC, 'app'), f).split(sep).slice(0, -1).filter((s) => !/^\(.*\)$/.test(s)));
const routeExists = (path: string) => {
  const segs = path.split(/[?#]/)[0].split('/').filter(Boolean);
  return ROUTES.some((r) => r.length === segs.length && r.every((seg, i) => /^\[.*\]$/.test(seg) || seg === segs[i]));
};

describe('navigation model', () => {
  const LIVE = '/trips/intent_0b0b0b0b-0000-4000-8000-0000000000b2/live?originLat=1';

  it('the live trip appears only with a real stored trip link', () => {
    const keys = (live: string | null) => primaryNavSections(live).flatMap((s) => s.items.map((i) => i.key));
    expect(keys(null)).not.toContain('live');
    expect(keys(LIVE)).toContain('live');
  });

  it('every navigation link points to an existing page', () => {
    const hrefs = [...primaryNavSections(LIVE).flatMap((s) => s.items), ...MOBILE_NAV_ITEMS].map((i) => i.href);
    expect(hrefs.filter((h) => !routeExists(h))).toEqual([]);
  });

  it('the mobile bottom bar has five destinations including Plan', () => {
    expect(MOBILE_NAV_ITEMS).toHaveLength(5);
    expect(MOBILE_NAV_ITEMS.map((i) => i.href)).toContain('/trips/plan');
  });

  it.each([
    ['/dashboard', { href: '/dashboard', exact: true }, true],
    ['/dashboard/x', { href: '/dashboard', exact: true }, false],
    ['/stations', { href: '/stations' }, true],
    ['/stations/abc/book', { href: '/stations' }, true],
    ['/stationsx', { href: '/stations' }, false],
    ['/trips/abc', { href: '/trips/plan' }, false],
    ['/trips/abc/live', { href: '/trips/abc/live?originLat=1' }, true],
    [null, { href: '/sos' }, false],
  ])('isNavItemActive(%s, %o) → %s', (pathname, item, expected) => {
    expect(isNavItemActive(pathname, item)).toBe(expected);
  });

  it.each([
    ['/dashboard', true, false],
    ['/trips/plan', true, true],
    ['/trips/abc', true, true],
    ['/trips/abc/summary', true, true],
    ['/trips/abc/live', false, true],
    ['/trips/abc/live/x', false, true],
    ['/stations', true, false],
  ])('%s: app shell %s, full-bleed %s', (path, shell, fullBleed) => {
    expect(usesAppShell(path)).toBe(shell);
    expect(isFullBleedRoute(path)).toBe(fullBleed);
  });
});

describe('the shell is used everywhere it should be', () => {
  it('application pages and trip pages share the AppShell', () => {
    expect(code('app/(dashboard)/layout.tsx')).toContain('<AppShell>{children}</AppShell>');
    expect(code('app/trips/layout.tsx')).toContain('<AppShell>{children}</AppShell>');
  });

  it('the shell has a skip link, one main landmark and leaves the live trip alone', () => {
    const shell = code('components/shared/AppShell.tsx');
    expect(shell).toContain('href="#main-content"');
    expect(shell).toContain('id="main-content"');
    expect(shell).toContain('const withShell = usesAppShell(pathname);');
    expect(shell).toContain('if (!withShell) return <>{children}</>;');
  });

  it('no page inside the shell renders its own <main>', () => {
    const shellPages = walk(join(SRC, 'app'))
      .map((f) => relative(SRC, f).split(sep).join('/'))
      .filter((f) => /^app\/(\(dashboard\)|trips)\//.test(f) && f.endsWith('.tsx') && !/\/live\//.test(f));
    expect(shellPages.filter((f) => /<main\b/.test(code(f)))).toEqual([]);
  });

  it('trip toolbars stick below the shell header', () => {
    expect(code('app/trips/[id]/page.tsx')).toMatch(/<header className="sticky top-16 /);
    expect(code('app/trips/plan/page.tsx')).toMatch(/className="sticky top-16 /);
  });

  it('pages do not add outer padding on top of the shell', () => {
    for (const f of walk(join(SRC, 'app', '(dashboard)')).filter((p) => p.endsWith(`${sep}page.tsx`))) {
      const src = readFileSync(f, 'utf8');
      const root = src.slice(src.lastIndexOf('\n  return (')).split('\n')[2] ?? '';
      expect(root, relative(SRC, f)).not.toMatch(/\bpx-4 sm:px-6\b/);
    }
  });
});

describe('header, rail, menu and bottom bar', () => {
  it('below md the header opens the same navigation in a left sheet', () => {
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).toContain('<Sheet side="left"');
    expect(navbar).toContain('<SidebarNav onNavigate={() => setMenuOpen(false)} />');
    expect(navbar).toContain('aria-label="Open menu"');
  });

  it('the desktop rail collapses, remembers it safely and does not animate its width', () => {
    const sidebar = code('components/shared/Sidebar.tsx');
    expect(sidebar).toContain("localStorage.setItem(RAIL_COLLAPSED_KEY, next ? '1' : '0')");
    // Restored before the first paint by the root layout's script (no 240 → 72px snap after hydration).
    expect(code('app/layout.tsx')).toContain('<script dangerouslySetInnerHTML={{ __html: RAIL_PREPAINT_SCRIPT }} />');
    expect(sidebar).toContain('aria-expanded={!collapsed}');
    expect(sidebar).not.toMatch(/transition-\[width\]|transition-all/);
    expect(sidebar).toContain("aria-current={active ? 'page' : undefined}");
  });

  it('the bottom bar uses real utilities and marks the current page', () => {
    const bottom = code('components/shared/MobileBottomNav.tsx');
    expect(bottom).not.toMatch(/bg-white\/92|backdrop-blur/);
    expect(bottom).toContain('bg-surface');
    expect(bottom).toContain("aria-current={active ? 'page' : undefined}");
    expect(bottom).toContain('!usesAppShell(pathname)');
  });

  it('the Copilot uses SafarAI branding, not another company’s', () => {
    expect(existsSync(join(SRC, 'components/copilot/ClaudeInspiredIcon.tsx'))).toBe(false);
    const files = walk(join(SRC, 'app')).concat(walk(join(SRC, 'components'))).filter((f) => /\.tsx?$/.test(f));
    const offenders = files.filter((f) => /D97757|C25E3E|E8957A|217,\s*119,\s*87|ClaudeInspired/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
    const fab = code('components/copilot/FloatingCoPilotButton.tsx');
    expect(fab).toContain('bg-action');
    expect(fab).toContain('hover:bg-action-pressed');
    expect(fab).toContain('aria-label="Ask SafarAI CoPilot"');
    expect(fab).not.toMatch(/animate-|hover:scale|blur-/);
  });
});

// Phase 1 (DEC-059): tablet rail, Copilot placement, inert overlays, landmarks, titles and page headers.
describe('Phase 1: app shell completion', () => {
  it('D2: the rail starts at md as an icon rail and expands only at lg; the menu is below md', () => {
    const sidebar = code('components/shared/Sidebar.tsx');
    expect(sidebar).toMatch(/'sticky top-16 hidden [^']*w-\[72px\][^']*md:flex'/);
    expect(sidebar).toContain("'lg:w-60 lg:[html[data-rail=collapsed]_&]:w-[72px]'");
    expect(sidebar).toContain('<SidebarNav variant="rail" />');
    // Icon-only links keep their name as screen-reader text, not only a tooltip.
    expect(sidebar).toContain("label: 'sr-only lg:not-sr-only lg:truncate lg:[html[data-rail=collapsed]_&]:sr-only'");
    expect(sidebar).toContain('<span className={classes.label}>{item.label}</span>');
    expect(sidebar).not.toContain('aria-label={collapsed ? item.label');
    // The collapse toggle exists only where expanding fits.
    expect(sidebar).toMatch(/'hidden min-h-\[44px\][^']*lg:flex'/);
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).toMatch(/aria-label="Open menu"[\s\S]*?focus-visible:ring-azure-500 md:hidden"/);
    expect(code('components/shared/MobileBottomNav.tsx')).toContain('md:hidden');
  });

  it('D3: one Copilot drawer, opened from the header (≥ md), the menu sheet and the floating button', () => {
    const fab = code('components/copilot/FloatingCoPilotButton.tsx');
    expect(fab.match(/<AIAssistantDrawer\b/g)).toHaveLength(1);
    expect(code('providers/index.tsx')).toContain('<CopilotProvider>{children}</CopilotProvider>');
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).toMatch(/onClick=\{openCopilot\}[\s\S]*?md:inline-flex/);
    expect(navbar).toMatch(/setMenuOpen\(false\);\s*openCopilot\(\);/);
    // Inside the shell the floating button is below md only, above the bottom bar and the safe area.
    expect(fab).toContain("shellMounted ? 'md:hidden' : 'md:bottom-7'");
    expect(fab).toContain('bottom-[calc(5rem+env(safe-area-inset-bottom))]');
    expect(code('components/shared/AppShell.tsx')).toMatch(/setShellMounted\(true\);\s*return \(\) => setShellMounted\(false\);/);
  });

  it('D3: the floating button never covers a map, and page ends scroll clear of it', () => {
    const fab = code('components/copilot/FloatingCoPilotButton.tsx');
    expect(fab).toContain("AVOID_FLOATING_ATTRIBUTE = 'data-avoid-floating'");
    expect(fab).toContain("hidden && 'invisible'");
    expect(fab).toContain('tabIndex={hidden ? -1 : undefined}');
    for (const map of ['components/map/StationLocatorMap.tsx', 'components/map/LeafletRouteMap.tsx', 'components/map/MapSkeleton.tsx']) {
      expect(code(map), map).toContain('data-avoid-floating=""');
    }
    // The national helplines on SOS are never covered either.
    expect(code('app/(dashboard)/sos/page.tsx')).toMatch(/<section aria-labelledby="helplines-heading" data-avoid-floating="">/);
    expect(code('components/shared/AppShell.tsx')).toContain("'min-w-0 flex-1 pb-40 focus:outline-none md:pb-8'");
  });

  it('dialogs and sheets make the rest of the page inert and restore only what they changed', () => {
    const dialog = code('components/ui/dialog.tsx');
    expect(dialog).toContain('for (const el of madeInert) el.inert = true;');
    expect(dialog).toContain('for (const el of madeInert) el.inert = false;');
    expect(dialog).toContain("!el.inert && el.tagName !== 'NEXT-ROUTE-ANNOUNCER'");
    expect(dialog).toContain('ref={rootRef}');
  });

  it('the landing page has header, one main and footer landmarks, and a skip link', () => {
    const landing = code('app/page.tsx');
    expect(landing.match(/<main\b/g)).toHaveLength(1);
    expect(landing).toContain('<main id="main-content"');
    expect(landing).toContain('href="#main-content"');
    const mainBlock = landing.slice(landing.indexOf('<main'), landing.indexOf('</main>'));
    expect(mainBlock).not.toMatch(/<LandingNavbar|<LandingFooter|<MobileBottomNav/);
  });

  it('the sign-in pages (outside the shell) are one main landmark each', () => {
    // Frontend rebuild slice 3: both pages render inside the shared AuthShell, which owns the one <main>.
    for (const page of ['app/(auth)/login/page.tsx', 'app/(auth)/register/page.tsx']) {
      expect(code(page), page).toContain('<AuthShell');
      expect(code(page), page).not.toMatch(/<main\b/);
    }
    const shell = code('components/auth/AuthShell.tsx');
    expect(shell.match(/<main\b/g)).toHaveLength(1);
    expect(shell).toContain('<main id="main-content"');
  });

  it('every page has its own document title', () => {
    expect(code('app/layout.tsx')).toContain("template: '%s · SafarAI'");
    const titled = (dir: string): boolean => {
      for (let d = dir; d !== join(SRC, 'app'); d = join(d, '..')) {
        const layout = join(d, 'layout.tsx');
        if (existsSync(layout) && /metadata[^=]*=\s*\{\s*title:/.test(readFileSync(layout, 'utf8'))) return true;
        const page = join(d, 'page.tsx');
        if (d === dir && existsSync(page) && /export const metadata/.test(readFileSync(page, 'utf8'))) return true;
      }
      return false;
    };
    const pages = walk(join(SRC, 'app')).filter((f) => f.endsWith(`${sep}page.tsx`));
    // The landing page uses the default title; redirect-only pages render nothing.
    const untitled = pages
      .filter((f) => !/redirect\(/.test(readFileSync(f, 'utf8')))
      .filter((f) => relative(join(SRC, 'app'), f) !== 'page.tsx')
      .filter((f) => !titled(join(f, '..')))
      .map((f) => relative(SRC, f).split(sep).join('/'));
    expect(untitled).toEqual([]);
  });

  it('the main pages use the shared PageHeader inside the shell container', () => {
    for (const page of ['app/(dashboard)/dashboard/page.tsx', 'app/(dashboard)/stations/page.tsx', 'app/(dashboard)/battery/page.tsx', 'app/(dashboard)/sos/page.tsx']) {
      const src = code(page);
      expect(src, page).toContain('<PageHeader');
      expect(src.match(/<h1\b/g), page).toBeNull(); // the one h1 comes from PageHeader
      expect(src, page).not.toMatch(/max-w-(6|7)xl mx-auto/);
      expect(src, page).not.toMatch(/shadow-soft-float"?>\s*<div>\s*<h1|backdrop-blur-xl border border-slate-200\/90 shadow-soft-float">\s*\n\s*<div>/);
    }
    // SOS keeps the national emergency number as the primary action and the dispatch notice.
    const sos = code('app/(dashboard)/sos/page.tsx');
    expect(sos).toMatch(/actions=\{\s*<a href="tel:112"/);
    expect(sos).toContain('data-testid="sos-dispatch-not-connected"');
  });
});

// Phase 1 QA fixes: the map placeholder states nothing about the world, and the floating Copilot uses the
// shell's own live-trip rule.
describe('Phase 1 QA fixes', () => {
  it('the map loading placeholder has no fabricated coordinates, stations or provider text', () => {
    const raw = readFileSync(join(SRC, 'components/map/MapSkeleton.tsx'), 'utf8');
    expect(raw).not.toMatch(/\d+\.\d+°\s*[NSEW]/); // coordinates
    expect(raw).not.toMatch(/GPS FIX|STN-\d+|POSTGIS|LEAFLET v/i);
    expect(raw).not.toMatch(/18\.92|72\.83|19\.07|72\.87/); // the former Mumbai fix and default
    const skeleton = code('components/map/MapSkeleton.tsx');
    expect(skeleton).toContain('role="status"');
    expect(skeleton).toContain('Loading the map…');
    expect(skeleton).toContain('data-avoid-floating=""');
  });

  it('map overlays stack inside the map, never above the header, bottom bar or dialogs', () => {
    const route = code('components/map/LeafletRouteMap.tsx');
    expect(route).toContain('<div data-avoid-floating="" className={`isolate ');
    // Every z-[1000] overlay sits inside that isolated wrapper.
    expect(route.indexOf('z-[1000]')).toBeGreaterThan(route.indexOf('className={`isolate '));
    // The station map has no overlay outside its Leaflet container (contained at z-10 by globals.css).
    expect(code('components/map/StationLocatorMap.tsx')).not.toContain('z-[1000]');
  });

  it('long account names and emails truncate instead of pushing header controls out', () => {
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).toContain('<div className="flex min-w-0 items-center gap-3">');
    expect(navbar).toContain('<div className="flex min-w-0 items-center gap-3 border-l border-slate-200 pl-3">');
    expect(navbar).toMatch(/<div className="truncate text-sm[^"]*">\{user\.name\}<\/div>/);
    expect(navbar).toMatch(/<div className="truncate text-xs[^"]*">\{user\.email\}<\/div>/);
    expect(navbar).toMatch(/aria-label="Sign out"[\s\S]*?className="flex h-10 w-10 shrink-0 /);
    // Frontend rebuild slice 1: no role badge in the global header (RBAC itself is unchanged).
    expect(navbar).not.toMatch(/RoleBadge/);
  });

  it('the mobile menu sheet closes when the viewport reaches md (no inert page, one Main nav)', () => {
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).toContain("window.matchMedia('(min-width: 768px)')");
    expect(navbar).toMatch(/if \(atMd\.matches\) setMenuOpen\(false\);/);
    expect(navbar).toContain("atMd.addEventListener('change', closeAtMd);");
    expect(navbar).toContain("return () => atMd.removeEventListener('change', closeAtMd);");
  });

  it('the floating Copilot hides exactly where the app shell does (the live trip)', () => {
    const fab = code('components/copilot/FloatingCoPilotButton.tsx');
    expect(fab).toContain('const onLiveTrip = !usesAppShell(pathname);');
    expect(fab).not.toMatch(/pathname\.includes\(/);
  });

  it.each([
    ['/trips/abc/live', false],
    ['/trips/abc/live?originLat=1', false],
    ['/trips/abc/live/', false],
    ['/dashboard', true],
    ['/', true],
    ['/login', true],
    ['/stations/live', true], // contains "/live" but is not the live trip
    ['/trips/abc/livestream', true],
    ['/trips/live', true],
    [null, true],
  ])('usesAppShell(%s) → %s (floating Copilot shown when true)', (path, shown) => {
    expect(usesAppShell(path?.split('?')[0])).toBe(shown);
  });
});
