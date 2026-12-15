import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The S-shaped route mark is also the site's favicon. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('road-mark h-10 w-10 shrink-0', className)} />
  );
}

/** Brand link to the landing page, used by the app header and the landing header. */
export function Brand({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="SafarAI home"
      className={cn(
        'brand-link inline-flex min-h-12 w-fit shrink-0 items-center gap-2.5 rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
        tone === 'dark' ? 'text-azure-700' : 'text-white', className
      )}
    >
      <BrandMark />
      <span className={cn('wordmark font-sans text-[1.45rem] font-bold leading-none tracking-[-0.055em]', tone === 'dark' ? 'text-slate-900' : 'text-white')}>
        SafarAI
      </span>
    </Link>
  );
}
