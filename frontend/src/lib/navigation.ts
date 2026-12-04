import { isProtectedRoute } from './auth-routes';

/**
 * App navigation (DESIGN.md §9). Only routes that exist are listed; the live trip appears only for a real
 * stored trip (lib/trip-navigation.ts). Icons are attached by the components.
 */
export type NavKey = 'dashboard' | 'trips' | 'plan' | 'planner' | 'live' | 'stations' | 'battery' | 'profile' | 'sos';

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  /** Active only on this exact path (the dashboard), not on paths below it. */
  exact?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/** Sidebar and mobile menu sections. `liveTripHref` is null unless a real trip was planned in this browser. */
export function primaryNavSections(liveTripHref: string | null, signedIn = true): NavSection[] {
  const sections: NavSection[] = [
    {
      title: 'Plan',
      items: [
        { key: 'dashboard', label: 'Dashboard', href: '/dashboard', exact: true },
        // Exact: /trips/plan and /trips/[id] are other pages.
        { key: 'trips', label: 'My trips', href: '/trips', exact: true },
        { key: 'plan', label: 'Plan a trip', href: '/trips/plan' },
        ...(liveTripHref ? [{ key: 'live' as const, label: 'Live trip', href: liveTripHref }] : []),
      ],
    },
    {
      title: 'Explore',
      items: [
        { key: 'stations', label: 'Charging stations', href: '/stations' },
        { key: 'battery', label: 'Battery health', href: '/battery' },
      ],
    },
    {
      title: 'Account',
      items: [{ key: 'profile', label: 'Profile', href: '/profile' }],
    },
    {
      title: 'Safety',
      items: [{ key: 'sos', label: 'Emergency SOS', href: '/sos' }],
    },
  ];
  if (signedIn) return sections;
  // Guests (DEC-070): sign-in-only destinations are not offered as navigation; each would only redirect to sign-in.
  return sections
    .map((section) => ({ ...section, items: section.items.filter((item) => !isProtectedRoute(item.href)) }))
    .filter((section) => section.items.length > 0);
}

/** The mobile bottom bar: the five most used destinations. Everything else is in the menu. */
export const MOBILE_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Home', href: '/dashboard', exact: true },
  { key: 'plan', label: 'Plan', href: '/trips/plan' },
  // DEC-070: My trips replaces the legacy route planner (it prefills driving conditions nobody entered; the page
  // stays reachable by URL until /trips/plan absorbs it, PAGES.md §10.1).
  { key: 'trips', label: 'Trips', href: '/trips', exact: true },
  { key: 'stations', label: 'Chargers', href: '/stations' },
  { key: 'sos', label: 'SOS', href: '/sos' },
];

/** The bottom bar for the current visitor: a guest's Home is the public landing page, not the signed-in dashboard. */
export function mobileNavItems(signedIn: boolean): NavItem[] {
  if (signedIn) return MOBILE_NAV_ITEMS;
  return MOBILE_NAV_ITEMS.filter((item) => !isProtectedRoute(item.href) || item.key === 'dashboard').map((item) =>
    item.key === 'dashboard' ? { ...item, href: '/' } : item
  );
}

/** Whether an item is the current page: exact match, or a path below it (segment boundary, query ignored). */
export function isNavItemActive(pathname: string | null | undefined, item: Pick<NavItem, 'href' | 'exact'>): boolean {
  if (!pathname) return false;
  const path = item.href.split(/[?#]/)[0];
  if (pathname === path) return true;
  return !item.exact && pathname.startsWith(`${path}/`);
}

/** Per-browser rail preference ('1' collapsed, '0' expanded). */
export const RAIL_COLLAPSED_KEY = 'safarai_sidebar_collapsed';

/**
 * Runs in <head> before the first paint (app/layout.tsx): marks <html data-rail="collapsed"> so the rail's
 * collapsed width and icon-only links come from CSS on the very first frame, without a 240 → 72px snap after
 * hydration. Storage may be unavailable; then the rail stays expanded.
 */
export const RAIL_PREPAINT_SCRIPT = `try{if(localStorage.getItem('${RAIL_COLLAPSED_KEY}')==='1')document.documentElement.setAttribute('data-rail','collapsed')}catch(e){}`;

/** The live trip is a driving surface: it replaces the app shell with its own controls (DESIGN.md §9, §21). */
export function usesAppShell(pathname: string | null | undefined): boolean {
  return !/^\/trips\/[^/]+\/live(\/|$)/.test(pathname ?? '');
}

/** Trip pages manage their own full-width layout (maps, sticky toolbars); other pages use the padded container. */
export function isFullBleedRoute(pathname: string | null | undefined): boolean {
  return /^\/trips(\/|$)/.test(pathname ?? '');
}
