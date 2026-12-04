import React from 'react';
import Link from 'next/link';
import { BatteryCharging, Compass, History, PhoneCall, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuickAction {
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  tone?: 'critical';
}

/** Every destination exists and works signed in (DOCS/PAGES.md §3.1 current navigation). */
export const DASHBOARD_QUICK_ACTIONS: readonly QuickAction[] = [
  { href: '/trips/plan', label: 'Plan a trip', hint: 'Route, energy and charging', icon: Compass },
  { href: '/trips', label: 'My trips', hint: 'Journeys on your account', icon: History },
  { href: '/stations', label: 'Find chargers', hint: 'Stations known to SafarAI', icon: Zap },
  { href: '/battery', label: 'Battery health', hint: 'From your recorded logs', icon: BatteryCharging },
  { href: '/sos', label: 'Emergency SOS', hint: 'National helplines', icon: PhoneCall, tone: 'critical' },
];

export function QuickActions() {
  return (
    <nav aria-labelledby="quick-actions-heading">
      <h2 id="quick-actions-heading" className="font-display text-lg font-semibold text-slate-900">
        Quick actions
      </h2>
      <ul className="mt-4 flex flex-wrap gap-x-3 border-y border-slate-200 py-1 sm:gap-x-5">
        {DASHBOARD_QUICK_ACTIONS.map(({ href, label, hint, icon: Icon, tone }) => (
          <li key={href}>
            <Link
              href={href}
              className={cn(
                'group flex min-h-12 items-center gap-2 rounded-control px-2 py-2',
                'transition-colors duration-micro ease-standard hover:bg-surface',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
                tone === 'critical' ? 'text-crimson-700' : 'text-azure-700'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="journey-nav text-sm font-semibold">{label}</span>
              <span className="sr-only"> — {hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
