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
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {DASHBOARD_QUICK_ACTIONS.map(({ href, label, hint, icon: Icon, tone }) => (
          <li key={href} className={cn(tone === 'critical' && 'col-span-2 sm:col-span-1')}>
            <Link
              href={href}
              className={cn(
                'group flex h-full min-h-[48px] items-center gap-3 rounded-card border border-slate-200 bg-surface p-4',
                'transition-[border-color,box-shadow,transform] duration-micro ease-standard',
                'hover:border-azure-500/40 hover:shadow-raised motion-safe:hover:-translate-y-px',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
                'sm:flex-col sm:items-start sm:gap-4',
                tone === 'critical' && 'hover:border-crimson-600/40'
              )}
            >
              <span
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-control',
                  tone === 'critical' ? 'bg-crimson-50 text-crimson-700' : 'bg-azure-50 text-azure-700'
                )}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                <span className="mt-0.5 hidden text-xs text-slate-500 sm:block">{hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
