'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BatteryCharging,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  History,
  LayoutDashboard,
  LifeBuoy,
  Radio,
  Route,
  UserRound,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { isNavItemActive, primaryNavSections, RAIL_COLLAPSED_KEY, type NavKey } from '@/lib/navigation';
import { eligibleLiveTripHref } from '@/lib/trip-navigation';
import { useLastPlannedTrip } from '@/lib/use-last-planned-trip';
import { useStoredPlanSession } from '@/lib/use-stored-plan-session';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';

export const NAV_ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  trips: History,
  plan: Compass,
  planner: Route,
  live: Radio,
  stations: Zap,
  battery: BatteryCharging,
  profile: UserRound,
  sos: LifeBuoy,
};

/**
 * Rail layout. The rail is icon-only at md (tablet) and shows labels at lg, unless <html data-rail="collapsed">
 * (set before the first paint, see RAIL_PREPAINT_SCRIPT). Collapsed styling is CSS, not React state, so the
 * first frame is already correct. Labels stay in the DOM as screen-reader text at every width.
 */
// Class names are written out in full: Tailwind only generates classes it finds literally in the source.
const RAIL = {
  heading: 'sr-only lg:not-sr-only lg:[html[data-rail=collapsed]_&]:sr-only',
  link: 'justify-center px-0 lg:justify-start lg:px-3 lg:[html[data-rail=collapsed]_&]:justify-center lg:[html[data-rail=collapsed]_&]:px-0',
  label: 'sr-only lg:not-sr-only lg:truncate lg:[html[data-rail=collapsed]_&]:sr-only',
};
const SHEET = { heading: '', link: 'px-3', label: 'truncate' };

/**
 * The navigation list, shared by the rail and the mobile menu. Only real routes; the live trip only for a
 * real stored trip (R1-G1), never a demo or summary link.
 */
export function SidebarNav({ variant = 'sheet', onNavigate }: { variant?: 'rail' | 'sheet'; onNavigate?: () => void }) {
  const pathname = usePathname();
  const activeTrip = useLastPlannedTrip();
  // DEC-064: the live trip item only while the backend still holds the stored plan's session.
  const { status: planSession } = useStoredPlanSession(activeTrip);
  // Guests are not offered sign-in-only pages (DEC-070); while the session is being restored the guest set is shown.
  const { user } = useAuth();
  const sections = primaryNavSections(eligibleLiveTripHref(activeTrip, planSession), user !== null);
  const classes = variant === 'rail' ? RAIL : SHEET;

  return (
    <nav aria-label="Main" className="journey-nav space-y-6">
      {sections.map((section) => (
        <div key={section.title}>
          <p className={cn('mb-2 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.15em] text-slate-500', classes.heading)}>
            {section.title}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => {
              const active = isNavItemActive(pathname, item);
              const Icon = NAV_ICONS[item.key];
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    title={variant === 'rail' ? item.label : undefined}
                    className={cn(
                      'flex min-h-12 items-center gap-3 rounded-control text-sm font-medium transition-colors duration-micro ease-standard',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
                      classes.link,
                      active ? 'bg-action text-white shadow-raised' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
                      item.key === 'sos' && !active && 'text-crimson-700 hover:text-crimson-700'
                    )}
                  >
                    <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-white' : item.key === 'sos' ? 'text-crimson-600' : 'text-slate-400')} aria-hidden="true" />
                    <span className={classes.label}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Navigation rail (≥ md, decision D2): a 72px icon rail at md (tablet); at lg 240px, or 72px when the
 * traveler collapsed it (kept per browser). The collapse toggle exists only at lg, where expanding fits.
 */
export function Sidebar() {
  // Mirrors <html data-rail> for the toggle's accessible state only; the layout itself is CSS.
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(document.documentElement.getAttribute('data-rail') === 'collapsed');
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (next) document.documentElement.setAttribute('data-rail', 'collapsed');
    else document.documentElement.removeAttribute('data-rail');
    try {
      localStorage.setItem(RAIL_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // The preference simply is not remembered.
    }
  };

  return (
    <aside
      className={cn(
        // Width changes instantly: layout properties are not animated (DESIGN.md §30).
        'sticky top-16 hidden h-[calc(100vh-4rem)] w-[72px] shrink-0 flex-col justify-between border-r border-slate-200 bg-surface p-3 md:flex',
        'lg:w-60 lg:[html[data-rail=collapsed]_&]:w-[72px]'
      )}
    >
      <div className="overflow-y-auto pt-3">
        <SidebarNav variant="rail" />
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={cn(
          'hidden min-h-[44px] items-center gap-3 rounded-control px-3 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:flex',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
          '[html[data-rail=collapsed]_&]:justify-center [html[data-rail=collapsed]_&]:px-0'
        )}
      >
        <ChevronsLeft className="h-5 w-5 [html[data-rail=collapsed]_&]:hidden" aria-hidden="true" />
        <ChevronsRight className="hidden h-5 w-5 [html[data-rail=collapsed]_&]:block" aria-hidden="true" />
        <span className="[html[data-rail=collapsed]_&]:hidden">Collapse</span>
      </button>
    </aside>
  );
}
