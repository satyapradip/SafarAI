'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { ButtonLink } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { Brand } from '@/components/shared/Brand';

/** Sections of this page plus the one public tool. Every link has a target. */
const LINKS = [
  { href: '#capabilities', label: 'What it does' },
  { href: '#how', label: 'How it works' },
  { href: '#routes', label: 'Example routes' },
  { href: '/stations', label: 'Charging stations' },
];

const LINK_CLASS =
  'rounded-control px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500';

/** Landing header: brand, page sections, sign-in (or dashboard when signed in) and the primary action. */
export function LandingHeader() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  // Like the app menu: the sheet exists below md only.
  useEffect(() => {
    if (!menuOpen) return;
    const atMd = window.matchMedia('(min-width: 768px)');
    const closeAtMd = () => {
      if (atMd.matches) setMenuOpen(false);
    };
    closeAtMd();
    atMd.addEventListener('change', closeAtMd);
    return () => atMd.removeEventListener('change', closeAtMd);
  }, [menuOpen]);

  const account = user ? { href: '/dashboard', label: 'Dashboard' } : { href: '/login', label: 'Sign in' };

  return (
    <header className="journey-overlay sticky top-0 z-40 border-b border-slate-200/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Brand />

        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={LINK_CLASS}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ButtonLink href={account.href} variant="ghost" className="hidden sm:inline-flex">
            {account.label}
          </ButtonLink>
          <ButtonLink href="/trips/plan" variant="primary" className="hidden sm:inline-flex">
            Plan a trip
          </ButtonLink>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-control text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 md:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <Sheet side="right" open={menuOpen} onClose={() => setMenuOpen(false)} aria-labelledby="landing-menu-title">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <h2 id="landing-menu-title" className="font-display text-lg font-semibold text-slate-900">
            Menu
          </h2>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
            className="flex h-11 w-11 items-center justify-center rounded-control text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Site" className="flex flex-col gap-1 p-3">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className={`${LINK_CLASS} min-h-[44px] flex items-center`}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-slate-200 p-4">
          <ButtonLink href="/trips/plan" variant="primary" size="lg" onClick={() => setMenuOpen(false)}>
            Plan a trip
          </ButtonLink>
          <ButtonLink href={account.href} variant="secondary" size="lg" onClick={() => setMenuOpen(false)}>
            {account.label}
          </ButtonLink>
        </div>
      </Sheet>
    </header>
  );
}
