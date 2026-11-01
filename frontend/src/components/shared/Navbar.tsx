'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogOut, Menu, MessageSquareText, Radio, X, Zap } from 'lucide-react';
import { useCopilot } from '@/components/copilot/FloatingCoPilotButton';
import { useAuth } from '@/providers/AuthProvider';
import { useSocket } from '@/providers/SocketProvider';
import { ButtonLink } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { liveTripHref } from '@/lib/trip-navigation';
import { useLastPlannedTrip } from '@/lib/use-last-planned-trip';
import { RoleBadge } from './RoleBadge';
import { SidebarNav } from './Sidebar';

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 rounded-control focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
      aria-label="SafarAI home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-control bg-azure-600 text-white" aria-hidden="true">
        <Zap className="h-4 w-4" />
      </span>
      <span className="font-display text-lg font-semibold tracking-tight text-slate-900">SafarAI</span>
    </Link>
  );
}

/**
 * App header (DESIGN.md §9): brand, the menu button below `md` (opens the navigation sheet; the rail takes
 * over from md), a quick link to a real live trip, the Copilot action (≥ md, decision D3), the realtime
 * connection state and the account.
 */
export function Navbar() {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const { open: openCopilot } = useCopilot();
  const [menuOpen, setMenuOpen] = useState(false);

  // The menu sheet exists below md only. If the viewport widens to md while it is open (rotation, resize),
  // close it so the page is not left inert behind a sheet whose button is gone, with a second "Main" nav.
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

  // R1-G1: the stored trip with only the facts it stored; no invented endpoints or demo id.
  const activeTrip = useLastPlannedTrip();
  const liveHudHref = liveTripHref(activeTrip);

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-surface px-4 sm:px-6">
      <div className="flex shrink-0 items-center gap-2">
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
        <Brand />
      </div>

      {/* min-w-0: only the account name/email may shrink (truncated); every control keeps its size. */}
      <div className="flex min-w-0 items-center gap-3">
        {/* Copilot entry from md up; below md the floating button and the menu sheet item open it. */}
        <button
          type="button"
          onClick={openCopilot}
          aria-label="Ask SafarAI"
          className="hidden h-10 shrink-0 items-center gap-2 rounded-control border border-slate-200 px-3 text-sm font-medium text-azure-700 hover:bg-azure-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 md:inline-flex"
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Ask SafarAI</span>
        </button>

        {/* Live trip quick launch (route guidance and device location; no vehicle telemetry is connected) */}
        {liveHudHref && (
          <ButtonLink href={liveHudHref} variant="secondary" size="sm" className="hidden shrink-0 sm:inline-flex">
            <Radio className="h-3.5 w-3.5 text-cyan-700" aria-hidden="true" />
            Live trip
          </ButtonLink>
        )}

        {/* Realtime server connection only. It says nothing about live vehicle, charger or trip data, so it
            is not labelled "Live"; when not connected it says so instead of "connecting" indefinitely. */}
        <span
          className={`hidden shrink-0 items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs font-medium md:inline-flex ${
            isConnected ? 'border-emerald-600/30 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-700'
          }`}
          title={isConnected ? 'Connected to the SafarAI realtime server' : 'Not connected to the SafarAI realtime server'}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isConnected ? 'bg-emerald-600' : 'bg-slate-400'}`} aria-hidden="true" />
          {isConnected ? 'Connected' : 'Offline'}
        </span>

        {user ? (
          <div className="flex min-w-0 items-center gap-3 border-l border-slate-200 pl-3">
            {/* Long names and emails truncate on one line each; the full text stays in the DOM. */}
            <div className="hidden min-w-0 max-w-[16rem] text-right sm:block" title={`${user.name} · ${user.email}`}>
              <div className="truncate text-sm font-medium leading-tight text-slate-900">{user.name}</div>
              <div className="truncate text-xs text-slate-500">{user.email}</div>
            </div>
            <span className="shrink-0 whitespace-nowrap">
              <RoleBadge role={user.role} />
            </span>
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-crimson-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <ButtonLink href="/login" variant="primary" size="sm">
            Sign in
          </ButtonLink>
        )}
      </div>

      {/* Navigation sheet below md: the same items as the rail, plus the Copilot entry. */}
      <Sheet side="left" open={menuOpen} onClose={() => setMenuOpen(false)} aria-labelledby="app-menu-title">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <h2 id="app-menu-title" className="font-display text-lg font-semibold text-slate-900">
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
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav onNavigate={() => setMenuOpen(false)} />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              openCopilot();
            }}
            className="mt-6 flex min-h-[44px] w-full items-center gap-3 rounded-control border-t border-slate-200 px-3 pt-4 text-sm font-medium text-azure-700 hover:bg-azure-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
          >
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            Ask SafarAI
          </button>
        </div>
      </Sheet>
    </header>
  );
}
