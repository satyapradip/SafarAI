'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Navigation, Zap, Activity, LifeBuoy } from 'lucide-react';

/**
 * SafarAI Light Glassmorphic Mobile Navigation Bar
 * 
 * Features:
 * - Restores exact original SafarAI features, icons, and links:
 *   1. Home (Home) -> /dashboard or /
 *   2. Planner (Navigation) -> /routes/planner
 *   3. Stations (Zap) -> /stations
 *   4. Battery (Activity) -> /battery
 *   5. SOS (LifeBuoy) -> /sos
 * - Clean light frosted glass background (`bg-white/92 backdrop-blur-2xl`)
 * - Sunny yellow circular active badge behind the active icon
 * - Warm amber active text label and sleek neutral gray for inactive items
 */
export function MobileBottomNav() {
  const pathname = usePathname();

  // Hide on auth pages and dedicated full-screen live HUD
  if (pathname === '/login' || pathname === '/register' || (pathname && pathname.includes('/live'))) {
    return null;
  }

  const navItems = [
    {
      href: '/dashboard',
      altHref: '/',
      label: 'Home',
      icon: Home,
      exact: true,
    },
    {
      href: '/routes/planner',
      label: 'Planner',
      icon: Navigation,
    },
    {
      href: '/stations',
      label: 'Stations',
      icon: Zap,
    },
    {
      href: '/battery',
      label: 'Battery',
      icon: Activity,
    },
    {
      href: '/sos',
      label: 'SOS',
      icon: LifeBuoy,
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation Bar"
      className="fixed bottom-0 inset-x-0 z-50 md:hidden bg-white/92 backdrop-blur-2xl border-t border-slate-200/80 shadow-[0_-4px_25px_rgba(0,0,0,0.06)] px-3 pt-2.5 pb-safe select-none"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center justify-between max-w-md mx-auto px-2">
        {navItems.map((item) => {
          const isActive =
            item.exact
              ? pathname === item.href || (item.altHref && pathname === item.altHref)
              : pathname.startsWith(item.href);

          const IconComponent = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center justify-center flex-1 py-1 transition-transform active:scale-95 group"
            >
              {/* Icon Container with Sunny Yellow Circle Badge when Active */}
              <div className="relative w-9 h-9 flex items-center justify-center">
                {isActive && (
                  <span
                    className="absolute w-7 h-7 rounded-full bg-amber-400 shadow-sm animate-in zoom-in-75 duration-200"
                    aria-hidden="true"
                  />
                )}
                <IconComponent
                  className={`relative z-10 w-6 h-6 transition-colors duration-200 ${
                    isActive
                      ? 'text-slate-950 stroke-[2.2]'
                      : 'text-slate-400 stroke-[1.8] group-hover:text-slate-600'
                  }`}
                />
              </div>

              {/* Text Label */}
              <span
                className={`text-[11px] mt-0.5 tracking-tight transition-colors duration-200 ${
                  isActive ? 'font-black text-amber-500' : 'font-medium text-slate-400 group-hover:text-slate-600'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
