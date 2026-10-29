'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { RoleBadge } from '@/components/shared/RoleBadge';
import {
  Navigation,
  MapPin,
  AlertTriangle,
  Zap,
  ArrowUpRight,
  BatteryCharging,
  Sparkles,
  Radio,
  Compass,
  Calendar,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DASHBOARD_NO_ACCOUNT_DATA,
  DASHBOARD_NO_TRIPS,
  LastPlannedTrip,
  parseLastPlannedTrip,
} from '@/lib/dashboard';

export default function DashboardPage() {
  const { user } = useAuth();

  // The last trip planned in this browser, with only the facts that plan stored. No trip, vehicle,
  // battery or history API exists yet (R0), so nothing else is shown or estimated.
  const [activeTrip, setActiveTrip] = useState<LastPlannedTrip | null>(null);

  useEffect(() => {
    const syncTrip = () => {
      if (typeof window === 'undefined') return;
      try {
        setActiveTrip(parseLastPlannedTrip(localStorage.getItem('safarai_last_active_trip')));
      } catch {
        // Storage unavailable: no trip is shown.
        setActiveTrip(null);
      }
    };
    syncTrip();
    window.addEventListener('safarai_active_trip_updated', syncTrip);
    return () => window.removeEventListener('safarai_active_trip_updated', syncTrip);
  }, []);

  const tripQuery =
    activeTrip?.originCoords && activeTrip.destCoords
      ? `?originLat=${activeTrip.originCoords[0]}&originLng=${activeTrip.originCoords[1]}&destLat=${activeTrip.destCoords[0]}&destLng=${activeTrip.destCoords[1]}&originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}`
      : '';
  // Links exist only for a real stored trip id; there is no demo trip.
  const liveHudHref = activeTrip?.tripId ? `/trips/${activeTrip.tripId}/live${tripQuery}` : null;
  const itineraryHref = activeTrip?.tripId ? `/trips/${activeTrip.tripId}${tripQuery}` : null;

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Hero Welcome Header with Antigravity Glassmorphism */}
      <div className="relative overflow-hidden p-6 sm:p-8 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-azure-100/60 via-sky-50/40 to-transparent rounded-bl-full pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-1.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Welcome back, {user ? user.name : 'EV Pilot'}
              </h1>
              {user && <RoleBadge role={user.role} />}
              {activeTrip && (
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800">
                  {activeTrip.originName} ➔ {activeTrip.destinationName}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-2xl">
              Plan a road trip with routing, energy and charging checks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {liveHudHref && (
              <Link href={liveHudHref}>
                <Button className="rounded-2xl gap-2 text-xs font-black bg-slate-950 text-cyan-300 hover:bg-slate-900 border border-cyan-500/50 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all">
                  <Radio className="w-4 h-4 text-cyan-400" />
                  <span>Open Live Trip</span>
                </Button>
              </Link>
            )}
            <Link href="/trips/plan">
              <Button className="rounded-2xl gap-2 text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg shadow-emerald-600/25 active:scale-95 transition-all">
                <Compass className="w-4 h-4" />
                <span>Plan Multi-Day Trip</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* SECTION 1: Quick Action Cards (4-Column Grid as specified in PAGES_SPECIFICATION.md) */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-azure-600" />
            <span>Mission Control Quick Actions</span>
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Action 1: Live Trip (only for a real planned trip) */}
          {liveHudHref && (
            <Link
              href={liveHudHref}
              className="relative overflow-hidden p-5 rounded-3xl bg-[#030712] border-2 border-cyan-500/60 shadow-[0_10px_30px_rgba(6,182,212,0.25)] hover:border-cyan-400 hover:scale-[1.02] transition-all duration-300 group"
            >
              <div className="flex items-center justify-between text-cyan-400 mb-3">
                <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">
                  In-Cabin Driving
                </span>
                <div className="p-2 rounded-xl bg-cyan-950 border border-cyan-500/40 text-cyan-300 group-hover:rotate-12 transition-transform">
                  <Radio className="w-4 h-4 text-cyan-400" />
                </div>
              </div>
              <div className="text-lg font-black text-white font-display">🚀 Open Live Trip</div>
              <p className="text-xs text-slate-400 mt-1 font-medium">
                Route and turn steps for your planned trip. Vehicle telemetry is not connected.
              </p>
              <div className="mt-4 flex items-center gap-1 text-xs font-bold text-cyan-400 group-hover:text-cyan-300">
                <span>Open</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          )}

          {/* Action 2: Plan Multi-Day Trip */}
          <Link
            href="/trips/plan"
            className="p-5 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-white border-2 border-emerald-500/50 shadow-soft-float hover:border-emerald-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-emerald-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Trip Planning
              </span>
              <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 group-hover:rotate-12 transition-transform">
                <Compass className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">🗺️ Plan Multi-Day Trip</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              Route, energy and charging checks for your trip.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-emerald-600 group-hover:text-emerald-700">
              <span>Start Trip Setup</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Action 3: Charging Stations */}
          <Link
            href="/stations"
            className="p-5 rounded-3xl bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-white border-2 border-amber-500/50 shadow-soft-float hover:border-amber-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-amber-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Charging
              </span>
              <div className="p-2 rounded-xl bg-amber-100 text-amber-700 group-hover:rotate-12 transition-transform">
                <Zap className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">⚡ Charging Stations</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              Stations known to SafarAI. Availability is shown only when a source reports it.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-amber-700 group-hover:text-amber-800">
              <span>Browse Stations</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Action 4: Emergency Help */}
          <Link
            href="/sos"
            className="p-5 rounded-3xl bg-gradient-to-br from-rose-500/10 via-red-500/5 to-white border-2 border-rose-500/50 shadow-soft-float hover:border-rose-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-rose-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                Helpline • 112
              </span>
              <div className="p-2 rounded-xl bg-rose-100 text-rose-700 group-hover:rotate-12 transition-transform">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">🛡️ Emergency Help</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              National emergency numbers to call directly. SafarAI does not dispatch help.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-rose-600 group-hover:text-rose-700">
              <span>Open Emergency Help</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>
      </div>

      {/* SECTION 2: Active & Upcoming Trips List (PAGES_SPECIFICATION.md Section 2) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-900 font-display flex items-center gap-2">
              <Calendar className="w-5 h-5 text-azure-600" />
              <span>Trips</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Trips are not saved to your account yet. Only the last trip planned in this browser is shown.
            </p>
          </div>
          <Link
            href="/trips/plan"
            className="text-xs font-black text-azure-600 hover:text-azure-700 flex items-center gap-1"
          >
            <span>+ New Trip</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {activeTrip ? (
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-soft-float space-y-4" data-testid="dashboard-last-planned-trip">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  Last planned in this browser
                </span>
                {activeTrip.totalDistanceKm !== undefined && (
                  <>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-semibold text-slate-500">{Math.round(activeTrip.totalDistanceKm)} km planned route</span>
                  </>
                )}
              </div>
              <h3 className="text-lg font-black text-slate-900 font-display">
                {activeTrip.originName} ➔ {activeTrip.destinationName}
              </h3>
            </div>

            {itineraryHref && liveHudHref && (
              <div className="flex items-center justify-between gap-3 pt-2">
                <Link
                  href={itineraryHref}
                  className="flex-1 text-center py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  View Itinerary
                </Link>
                <Link
                  href={liveHudHref}
                  className="flex-1 text-center py-2.5 rounded-xl bg-slate-950 text-cyan-300 hover:bg-slate-900 border border-cyan-500/40 text-xs font-black shadow-md transition flex items-center justify-center gap-1.5"
                >
                  <Radio className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Live Trip</span>
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div
            className="p-8 rounded-3xl bg-white border border-slate-200/90 shadow-soft-float text-center space-y-2"
            data-testid="dashboard-no-trips"
          >
            <Inbox className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-black text-slate-900">{DASHBOARD_NO_TRIPS}</p>
          </div>
        )}
      </div>

      {/* Vehicle, battery and trip history: no data source exists yet, so no figures are shown */}
      <div
        className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2"
        data-testid="dashboard-no-account-data"
      >
        <div className="flex items-center gap-2 text-xs font-black text-slate-500 uppercase tracking-wider">
          <BatteryCharging className="w-4 h-4" />
          <span>Vehicle, Battery & Trip History</span>
        </div>
        <p className="text-sm font-bold text-slate-700">{DASHBOARD_NO_ACCOUNT_DATA}</p>
      </div>

      {/* Main Feature Cards Grid with Spatial Weightless Hover */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          href="/routes/planner"
          className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float hover:border-azure-500/50 flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-azure-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-xs">
              <Navigation className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-slate-900 font-display flex items-center justify-between">
              <span>Topographic Route Planner</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-azure-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </h3>
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed font-medium">
              Plan EV trips with deterministic route, energy and charging checks.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-black text-azure-600 group-hover:text-azure-700 flex items-center gap-1">
            <span>Launch Planner</span>
            <span className="group-hover:translate-x-1 transition-transform">&rarr;</span>
          </div>
        </Link>

        <Link
          href="/stations"
          className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float hover:border-emerald-500/50 flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-xs">
              <MapPin className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-slate-900 font-display flex items-center justify-between">
              <span>Charging Station Locator</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </h3>
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed font-medium">
              Find charging stations known to SafarAI. Availability is shown only when a source reports it.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-black text-emerald-600 group-hover:text-emerald-700 flex items-center gap-1">
            <span>Find Chargers</span>
            <span className="group-hover:translate-x-1 transition-transform">&rarr;</span>
          </div>
        </Link>

        <Link
          href="/battery"
          className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float hover:border-teal-500/50 flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-xs">
              <BatteryCharging className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-slate-900 font-display flex items-center justify-between">
              <span>Battery Health</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </h3>
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed font-medium">
              Battery health estimated from the battery logs recorded for your vehicle.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-black text-teal-600 group-hover:text-teal-700 flex items-center gap-1">
            <span>View Battery Health</span>
            <span className="group-hover:translate-x-1 transition-transform">&rarr;</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
