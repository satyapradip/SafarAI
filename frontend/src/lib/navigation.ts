/**
 * App navigation (DESIGN.md §9). Only routes that exist are listed; the live trip appears only for a real
 * stored trip (lib/trip-navigation.ts). Icons are attached by the components.
 */
export type NavKey = 'dashboard' | 'plan' | 'planner' | 'live' | 'stations' | 'battery' | 'sos';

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
export function primaryNavSections(liveTripHref: string | null): NavSection[] {
  return [
    {
      title: 'Plan',
      items: [
        { key: 'dashboard', label: 'Dashboard', href: '/dashboard', exact: true },
        { key: 'plan', label: 'Plan a trip', href: '/trips/plan' },
        { key: 'planner', label: 'Route planner', href: '/routes/planner' },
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
      title: 'Safety',
      items: [{ key: 'sos', label: 'Emergency SOS', href: '/sos' }],
    },
  ];
}

/** The mobile bottom bar: the five most used destinations. Everything else is in the menu. */
export const MOBILE_NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Home', href: '/dashboard', exact: true },
  { key: 'plan', label: 'Plan', href: '/trips/plan' },
  { key: 'planner', label: 'Planner', href: '/routes/planner' },
  { key: 'stations', label: 'Chargers', href: '/stations' },
  { key: 'sos', label: 'SOS', href: '/sos' },
];

/** Whether an item is the current page: exact match, or a path below it (segment boundary, query ignored). */
export function isNavItemActive(pathname: string | null | undefined, item: Pick<NavItem, 'href' | 'exact'>): boolean {
  if (!pathname) return false;
  const path = item.href.split(/[?#]/)[0];
  if (pathname === path) return true;
  return !item.exact && pathname.startsWith(`${path}/`);
}

/** The live trip is a driving surface: it replaces the app shell with its own controls (DESIGN.md §9, §21). */
export function usesAppShell(pathname: string | null | undefined): boolean {
  return !/^\/trips\/[^/]+\/live(\/|$)/.test(pathname ?? '');
}

/** Trip pages manage their own full-width layout (maps, sticky toolbars); other pages use the padded container. */
export function isFullBleedRoute(pathname: string | null | undefined): boolean {
  return /^\/trips(\/|$)/.test(pathname ?? '');
}
