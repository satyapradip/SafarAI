import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { safeNextPath } from '@/lib/auth-routes';
import roadHero from '@/assets/drives/himalayas.webp';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { Brand } from '@/components/shared/Brand';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

export const PASSWORD_HINT = 'Use at least 8 characters, one uppercase letter and one number.';

export function AuthShell({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main id="main-content" className="min-h-[100svh] bg-canvas text-slate-900">
      <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-slate-200 px-5 py-2 sm:px-8">
        <Brand />
        <ThemeToggle />
      </header>
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-6 sm:px-8 sm:py-12 lg:grid-cols-2 lg:gap-16 lg:py-8">
        <aside aria-label="Guest trip planner" className="relative hidden min-h-[min(76svh,44rem)] self-stretch overflow-hidden rounded-panel bg-obsidian lg:block">
          <Image src={roadHero} fill sizes="(min-width: 1024px) 1152px, 1px" alt="" className="object-cover object-[72%_55%]" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-8 pb-8 pt-24 text-white">
            <h2 className="font-serif text-5xl leading-tight">The open road awaits</h2>
            <ButtonLink href="/trips/plan" prefetch={false} size="lg" variant="secondary" className="mt-5">
              Plan a trip as a guest <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
          </div>
        </aside>
        <div className="auth-form mx-auto w-full max-w-md lg:py-8" data-avoid-floating="">
          <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-700">{description}</p>
          <div className="mt-6">{children}</div>
          <div className="mt-6 border-t border-slate-200 pt-5 text-sm text-slate-700">{footer}</div>
          <ButtonLink href="/trips/plan" prefetch={false} size="lg" variant="secondary" className="mt-5 w-full lg:hidden">
            Plan a trip as a guest <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}

function ReturnAwareLink({ href, children }: {href: '/login' | '/register'; children: React.ReactNode}) {
  const next = safeNextPath(useSearchParams()?.get('next'));
  return <Link href={next ? href + '?next=' + encodeURIComponent(next) : href} className="font-semibold">{children}</Link>;
}

/** Keep the protected destination when a visitor moves between forms before signing in. */
export function AuthSwitchLink(props: {href: '/login' | '/register'; children: React.ReactNode}) {
  return (
    <React.Suspense fallback={<Link href={props.href} className="font-semibold">{props.children}</Link>}>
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
      {shown ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}
