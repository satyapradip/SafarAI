'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isNavItemActive, mobileNavItems, usesAppShell } from '@/lib/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './Sidebar';

/**
 * Mobile bottom navigation (below md, DESIGN.md §9): the five most used destinations; the rest are in the
 * header menu. Hidden on sign-in pages and on the live trip, which has its own driving controls.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (pathname === '/login' || pathname === '/register' || !usesAppShell(pathname)) {
    return null;
  }

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-surface shadow-overlay md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-2">
        {mobileNavItems(user !== null).map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = NAV_ICONS[item.key];
          const isSos = item.key === 'sos';
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-control text-xs font-medium',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-azure-500',
                  active ? 'text-azure-700' : isSos ? 'text-crimson-700' : 'text-slate-500'
                )}
              >
                <span
                  className={cn('flex h-7 w-12 items-center justify-center rounded-pill', active && 'bg-action text-white')}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
