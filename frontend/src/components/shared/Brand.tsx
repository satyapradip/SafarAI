import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The S-shaped route mark is also the site's favicon. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <Image src="/favicon.svg" alt="" width={40} height={40} unoptimized className={cn('h-10 w-10 shrink-0', className)} />
  );
}

/** Brand link to the landing page, used by the app header and the landing header. */
export function Brand({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="SafarAI home"
      className={cn(
        'inline-flex min-h-12 w-fit shrink-0 items-center gap-2.5 rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
        className
      )}
    >
      <BrandMark />
      <span className={cn('font-display text-[1.4rem] font-bold leading-none tracking-[-0.08em]', tone === 'dark' ? 'text-slate-900' : 'text-white')}>
        Safar<span className={tone === 'dark' ? 'text-azure-700' : 'text-white/70'}>AI</span>
      </span>
    </Link>
  );
}
