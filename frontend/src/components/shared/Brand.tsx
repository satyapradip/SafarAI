import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The SafarAI mark: a route line from origin to destination through one charging stop. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-9 w-9', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-action" />
      <path d="M9 22.5c3.5 0 4-4.5 7-6.5s7-1 7-6.5" fill="none" stroke="white" strokeWidth="2.25" strokeLinecap="round" />
      <circle cx="9" cy="22.5" r="2.25" fill="white" />
      <circle cx="16" cy="16" r="2.25" className="fill-cyan-500" stroke="white" strokeWidth="1.5" />
      <circle cx="23" cy="9.5" r="2.25" fill="white" />
    </svg>
  );
}

/** Brand link to the landing page, used by the app header and the landing header. */
export function Brand({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="SafarAI home"
      className={cn(
        'flex items-center gap-2.5 rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
        className
      )}
    >
      <BrandMark />
      <span className={cn('font-display text-lg font-semibold tracking-tight', tone === 'dark' ? 'text-slate-900' : 'text-white')}>
        SafarAI
      </span>
    </Link>
  );
}
