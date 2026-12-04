import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/shared/Brand';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

export function PolicyLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
      <div className="flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </div>
      <h1 className="mt-12 font-display text-display-1 font-semibold">{title}</h1>
      <div className="mt-8 space-y-7 border-y border-slate-200 py-6 leading-relaxed text-slate-700">
        {children}
      </div>
      <nav aria-label="Legal pages" className="mt-6 flex flex-wrap gap-5">
        <Link href="/privacy" className="py-3 font-semibold text-azure-700 underline">Privacy notice</Link>
        <Link href="/terms" className="py-3 font-semibold text-azure-700 underline">Terms of service</Link>
      </nav>
    </main>
  );
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-2"><h2 className="font-display text-display-3 font-semibold text-slate-900">{title}</h2>{children}</section>;
}
