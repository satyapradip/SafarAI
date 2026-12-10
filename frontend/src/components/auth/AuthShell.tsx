import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { safeNextPath } from '@/lib/auth-routes';
import roadHero from '@/assets/ev-road-hero.webp';
import { ArrowUpRight, Eye, EyeOff } from 'lucide-react';
import { Brand } from '@/components/shared/Brand';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

export function AuthShell({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main id="main-content" className="min-h-[100svh] bg-canvas text-slate-900">
      <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-slate-200 px-5 py-2 sm:px-8">
        <Brand />
        <ThemeToggle />
      </header>
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-7 sm:px-8 sm:py-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <aside aria-label="Guest trip planner" className="relative hidden min-h-[30rem] self-stretch overflow-hidden rounded-panel bg-obsidian lg:block">
          <Image src={roadHero} fill sizes="(min-width: 1280px) 576px, 45vw" alt="" className="object-cover object-[67%_55%]" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent px-8 pb-8 pt-20 text-white">
            <h2 className="font-display text-3xl font-semibold">Just planning a drive?</h2>
            <Link href="/trips/plan" prefetch={false} className="mt-2 inline-flex min-h-12 items-center gap-2 font-medium underline underline-offset-4">
              Plan a trip as a guest <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </aside>
        <div className="mx-auto w-full max-w-[26rem]" data-avoid-floating="">
          <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] font-semibold leading-tight tracking-[-0.045em]">{title}</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-700">{description}</p>
          <div className="mt-6">{children}</div>
          <div className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-700">{footer}</div>
          <Link href="/trips/plan" prefetch={false} className="mt-1 inline-flex min-h-12 items-center gap-1 text-sm font-medium text-azure-700 underline underline-offset-4 lg:hidden">
            Plan a trip as a guest <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}

function ReturnAwareLink({ href, children }: {href: '/login' | '/register'; children: React.ReactNode}) {
  const next = safeNextPath(useSearchParams()?.get('next'));
  return <Link href={next ? href + '?next=' + encodeURIComponent(next) : href} className="font-semibold text-azure-700 underline underline-offset-4">{children}</Link>;
}

/** Keep the protected destination when a visitor moves between forms before signing in. */
export function AuthSwitchLink(props: {href: '/login' | '/register'; children: React.ReactNode}) {
  return (
    <React.Suspense fallback={<Link href={props.href} className="font-semibold text-azure-700 underline underline-offset-4">{props.children}</Link>}>
      <ReturnAwareLink {...props} />
    </React.Suspense>
  );
}

/** Password input with a show/hide toggle; the toggle is a real button with a state-reflecting name. */
export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Show password"
      aria-pressed={shown}
      className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-slate-500 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
    >
      {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
