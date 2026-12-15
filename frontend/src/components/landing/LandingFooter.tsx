import React from 'react';
import Link from 'next/link';
import { ArrowRight, PhoneCall } from 'lucide-react';
import { Brand } from '@/components/shared/Brand';
import { ButtonLink } from '@/components/ui/button';

/** Closing call to action and site footer. Only working destinations; 112 is India's national emergency number. */
const GROUPS = [
  {
    title: 'Plan',
    links: [
      { href: '/trips/plan', label: 'Plan a trip' },
      { href: '/#routes', label: 'Example routes' },
      { href: '/stations', label: 'Charging stations' },
    ],
  },
  {
    // Account pages need sign-in; guests are offered the entry points instead of pages that would redirect.
    title: 'Account',
    links: [
      { href: '/login', label: 'Sign in' },
      { href: '/register', label: 'Create an account' },
    ],
  },
  {
    title: 'Safety',
    links: [{ href: '/sos', label: 'Emergency help' }],
  },
  {
    title: 'Legal',
    links: [{ href: '/privacy', label: 'Privacy notice' }, { href: '/terms', label: 'Terms of service' }],
  },
];

const LINK = 'inline-flex min-h-[44px] items-center rounded-control text-sm text-white/90 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500';

export function LandingFooter() {
  return (
    <footer className="bg-obsidian text-white">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-8 border-b border-white/10 py-16 md:flex-row md:items-end lg:py-20">
          <h2 className="max-w-2xl font-display text-display-1 font-semibold text-balance">Ready for the <em className="font-editorial font-normal">open road?</em></h2>
          <ButtonLink href="/trips/plan" size="lg" variant="secondary" className="w-full shrink-0 sm:w-auto">
            Plan a trip
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>

        <div className="grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
          <div>
            <Brand tone="light" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
              Plan electric road trips across India.
            </p>
          </div>
          {GROUPS.map((g) => (
            <nav key={g.title} aria-label={g.title}>
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">{g.title}</h3>
              <ul className="mt-3 space-y-1">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={LINK}>
                      {l.label}
                    </Link>
                  </li>
                ))}
                {g.title === 'Safety' && (
                  <li>
                    <a href="tel:112" className={`${LINK} gap-1.5 font-semibold text-white`}>
                      <PhoneCall className="h-4 w-4 text-crimson-600" aria-hidden="true" />
                      Call 112
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          ))}
        </div>

        <p className="border-t border-white/10 py-6 text-xs text-slate-400">© {new Date().getFullYear()} SafarAI</p>
      </div>
    </footer>
  );
}
