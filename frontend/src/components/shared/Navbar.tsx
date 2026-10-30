'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { useSocket } from '@/providers/SocketProvider';
import { RoleBadge } from './RoleBadge';
import { Zap, LogOut, Radio, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { parseLastPlannedTrip, type LastPlannedTrip } from '@/lib/dashboard';
import { liveTripHref } from '@/lib/trip-navigation';

/**
 * SafarAI Core Dashboard Top Navigation Bar
 * Features real-time socket status, user identity, quick home link, and neo-brutalist tactile styling.
 */
export function Navbar() {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();

  // R1-G1: the stored trip with only the facts it stored; no invented endpoints or demo id.
  const [activeTrip, setActiveTrip] = useState<LastPlannedTrip | null>(null);

  useEffect(() => {
    const syncTrip = () => {
      if (typeof window === 'undefined') return;
      try {
        setActiveTrip(parseLastPlannedTrip(localStorage.getItem('safarai_last_active_trip')));
      } catch {
        // Storage unavailable (e.g. blocked site data): keep the current trip context.
      }
    };
    syncTrip();
    window.addEventListener('safarai_active_trip_updated', syncTrip);
    return () => window.removeEventListener('safarai_active_trip_updated', syncTrip);
  }, []);

  // The HUD quick launch is shown only for a real stored trip (R1-G1), never a demo trip.
  const liveHudHref = liveTripHref(activeTrip);

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b-2 border-slate-900/10 bg-white/95 backdrop-blur-xl px-4 sm:px-6 shadow-xs">
      <div className="flex items-center space-x-3 sm:space-x-4">
        {/* Brand & Logo */}
        <Link href="/" className="flex items-center space-x-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-900 text-white border-2 border-slate-900 shadow-neo-sm group-hover:scale-105 transition-transform">
            <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
          </div>
          <span className="text-xl font-black tracking-tight text-slate-900 font-display">
            Safar<span className="text-azure-600">AI</span>
          </span>
        </Link>

        {/* Quick Back to Landing link */}
        <Link
          href="/"
          className="hidden sm:inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-beige-100 transition border border-transparent hover:border-slate-200"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
      </div>

      <div className="flex items-center space-x-3 sm:space-x-4">
        {/* Live trip quick launch (route guidance and device location; no vehicle telemetry is connected) */}
        {liveHudHref && (
          <Link
            href={liveHudHref}
            className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            <span>Live trip</span>
          </Link>
        )}

        {/* Realtime server connection only. It says nothing about live vehicle, charger or trip data, so it
            is not labelled "Live"; when not connected it says so instead of "connecting" indefinitely. */}
        <div
          className={`hidden sm:flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
            isConnected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-slate-100 border-slate-200 text-slate-600'
          }`}
          title={isConnected ? 'Connected to the SafarAI realtime server' : 'Not connected to the SafarAI realtime server'}
        >
          <Radio className={`w-3 h-3 ${isConnected ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
          <span>{isConnected ? 'Connected' : 'Offline'}</span>
        </div>

        {user ? (
          <div className="flex items-center space-x-3 pl-3 border-l-2 border-slate-200">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-black text-slate-900 leading-none">{user.name}</div>
              <div className="text-[10px] text-slate-500 font-bold mt-0.5">{user.email}</div>
            </div>
            <RoleBadge role={user.role} />
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-2 rounded-xl bg-white border-2 border-slate-900 text-slate-700 hover:text-rose-600 hover:bg-rose-50 shadow-neo-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link href="/login">
            <Button size="sm" variant="neo-azure" className="text-xs">
              Sign In
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
