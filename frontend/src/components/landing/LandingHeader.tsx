'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, MessageSquareText, X } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { Button, ButtonLink } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { Brand } from '@/components/shared/Brand';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { useCopilot } from '@/components/copilot/FloatingCoPilotButton';

/** Sections of this page plus the one public tool. Every link has a target. */
const LINKS = [
  { href: '#capabilities', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#routes', label: 'Routes' },
  { href: '/stations', label: 'Chargers' },
];

const LINK_CLASS =
  'rounded-control px-3 py-2 text-[0.9375rem] font-medium text-slate-700 transition-colors duration-micro ease-standard hover:text-azure-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500';

/** Landing header: brand, page sections, sign-in (or dashboard when signed in) and the primary action. */
export function LandingHeader() {
  const { user } = useAuth();
  const { open: openCopilot } = useCopilot();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the sheet when the desktop navigation takes over.
  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [menuOpen]);

  const account = user ? { href: '/dashboard', label: 'Dashboard' } : { href: '/login', label: 'Sign in' };

  return (
    <header className="journey-overlay journey-nav sticky top-0 z-40 border-b border-slate-200/80">
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:gap-4 lg:px-8">
        <Brand />

        <nav aria-label="Site" className="hidden items-center lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={LINK_CLASS}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <ButtonLink href={account.href} variant="ghost" className="hidden font-display sm:inline-flex">
            {account.label}
          </ButtonLink>
          <ButtonLink href="/trips/plan" variant="primary" className="hidden font-display sm:inline-flex">
            Plan a trip
          </ButtonLink>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="flex h-12 w-12 items-center justify-center rounded-control text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 lg:hidden"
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
          <Button variant="ghost" size="lg" onClick={() => {
            setMenuOpen(false);
            openCopilot();
          }}>
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            Ask SafarAI
          </Button>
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
