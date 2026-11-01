'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BatteryCharging,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  LayoutDashboard,
  LifeBuoy,
  Radio,
  Route,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { isNavItemActive, primaryNavSections, type NavKey } from '@/lib/navigation';
import { liveTripHref } from '@/lib/trip-navigation';
import { useLastPlannedTrip } from '@/lib/use-last-planned-trip';
import { cn } from '@/lib/utils';

export const NAV_ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  plan: Compass,
  planner: Route,
  live: Radio,
  stations: Zap,
  battery: BatteryCharging,
  sos: LifeBuoy,
};

/**
 * When the list shows icons only. The rail is icon-only at md (tablet) and expands at lg unless the traveler
 * collapsed it; the menu sheet always shows labels. Labels stay in the DOM as screen-reader text, so every
 * link keeps its accessible name at every width.
 */
type Compact = 'never' | 'below-lg' | 'always';

const COMPACT_CLASSES: Record<Compact, { heading: string; link: string; label: string }> = {
  never: { heading: '', link: 'px-3', label: 'truncate' },
  'below-lg': {
    heading: 'sr-only lg:not-sr-only',
    link: 'justify-center px-0 lg:justify-start lg:px-3',
    label: 'sr-only lg:not-sr-only lg:truncate',
  },
  always: { heading: 'sr-only', link: 'justify-center px-0', label: 'sr-only' },
};

/**
 * The navigation list, shared by the rail and the mobile menu. Only real routes; the live trip only for a
 * real stored trip (R1-G1), never a demo or summary link.
 */
export function SidebarNav({
  variant = 'sheet',
  collapsed = false,
  onNavigate,
}: {
  variant?: 'rail' | 'sheet';
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const activeTrip = useLastPlannedTrip();
  const sections = primaryNavSections(liveTripHref(activeTrip));
  const compact: Compact = variant === 'sheet' ? 'never' : collapsed ? 'always' : 'below-lg';
  const classes = COMPACT_CLASSES[compact];

  return (
    <nav aria-label="Main" className="space-y-6">
      {sections.map((section) => (
        <div key={section.title}>
          <p className={cn('mb-2 px-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500', classes.heading)}>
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
                    title={compact === 'never' ? undefined : item.label}
                    className={cn(
                      'flex min-h-[44px] items-center gap-3 rounded-control text-sm font-medium transition-colors duration-micro ease-standard',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
                      classes.link,
                      active ? 'bg-azure-50 text-azure-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
                      item.key === 'sos' && !active && 'text-crimson-700 hover:text-crimson-700'
                    )}
                  >
                    <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-azure-600' : item.key === 'sos' ? 'text-crimson-600' : 'text-slate-400')} aria-hidden="true" />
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

const COLLAPSED_KEY = 'safarai_sidebar_collapsed';

/**
 * Navigation rail (≥ md, decision D2): a 72px icon rail at md (tablet); at lg 240px, or 72px when the
 * traveler collapsed it (kept per browser). The collapse toggle exists only at lg, where expanding fits.
 */
export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);

  // Restored after mount (the server render is expanded); storage may be unavailable.
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === '1');
    } catch {
      // Keep the expanded default.
    }
  }, []);

  const toggle = () => {
    setCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // The preference simply is not remembered.
      }
      return next;
    });
  };

  return (
    <aside
      className={cn(
        // Width changes instantly: layout properties are not animated (DESIGN.md §30).
        'sticky top-16 hidden h-[calc(100vh-4rem)] w-[72px] shrink-0 flex-col justify-between border-r border-slate-200 bg-surface p-3 md:flex',
        !collapsed && 'lg:w-60'
      )}
    >
      <div className="overflow-y-auto pt-3">
        <SidebarNav variant="rail" collapsed={collapsed} />
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={cn(
          'hidden min-h-[44px] items-center gap-3 rounded-control px-3 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:flex',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
          collapsed && 'justify-center px-0'
        )}
      >
        {collapsed ? <ChevronsRight className="h-5 w-5" aria-hidden="true" /> : <ChevronsLeft className="h-5 w-5" aria-hidden="true" />}
        {!collapsed && <span>Collapse</span>}
      </button>
    </aside>
  );
}
