'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { RoleBadge } from '@/components/shared/RoleBadge';
import {
  Navigation,
  MapPin,
  Activity,
  AlertTriangle,
  Zap,
  ArrowUpRight,
  BatteryCharging,
  Sparkles,
  Radio,
  Compass,
  Calendar,
  ChevronRight,
  CloudSun,
  Flame,
  Award,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DashboardPage() {
  const { user } = useAuth();

  const [activeTrip, setActiveTrip] = useState<{
    originName: string;
    destinationName: string;
    corridorName: string;
    originCoords: [number, number];
    destCoords: [number, number];
    tripId?: string;
    totalDistanceKm?: number;
    totalDurationMinutes?: number;
  } | null>(null);

  useEffect(() => {
    const syncTrip = () => {
      if (typeof window === 'undefined') return;
      try {
        const stored = localStorage.getItem('safarai_last_active_trip');
        if (stored) {
          const parsed = JSON.parse(stored);
          const origCoords: [number, number] = parsed.originCoords || (parsed.originLat ? [parsed.originLat, parsed.originLng] : [19.0657, 72.8688]);
          const dstCoords: [number, number] = parsed.destCoords || (parsed.destLat ? [parsed.destLat, parsed.destLng] : [15.4909, 73.8278]);
          setActiveTrip({
            originName: parsed.originName || 'Origin Hub',
            destinationName: parsed.destinationName || parsed.destName || 'Destination Hub',
            corridorName: parsed.corridorName || `${parsed.originName || 'Origin'} ➔ ${parsed.destinationName || parsed.destName || 'Destination'}`,
            originCoords: origCoords,
            destCoords: dstCoords,
            tripId: parsed.tripId || parsed.id,
            totalDistanceKm: parsed.totalDistanceKm || parsed.distanceKm,
            totalDurationMinutes: parsed.totalDurationMinutes || parsed.durationMinutes,
          });
        }
      } catch {
        // Storage unavailable or a malformed stored trip: keep the current trip context.
      }
    };
    syncTrip();
    window.addEventListener('safarai_active_trip_updated', syncTrip);
    return () => window.removeEventListener('safarai_active_trip_updated', syncTrip);
  }, []);

  const liveHudHref = activeTrip?.originCoords
    ? `/trips/${activeTrip.tripId || 'demo'}/live?originLat=${activeTrip.originCoords[0]}&originLng=${activeTrip.originCoords[1]}&destLat=${activeTrip.destCoords[0]}&destLng=${activeTrip.destCoords[1]}&originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}`
    : '/trips/demo/live';

  const summaryHref = activeTrip
    ? `/trips/${activeTrip.tripId || 'demo'}/summary?originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}&distanceKm=${activeTrip.totalDistanceKm || 164}`
    : '/trips/demo/summary';

  const itineraryHref = activeTrip?.originCoords
    ? `/trips/${activeTrip.tripId || 'demo'}?originLat=${activeTrip.originCoords[0]}&originLng=${activeTrip.originCoords[1]}&destLat=${activeTrip.destCoords[0]}&destLng=${activeTrip.destCoords[1]}&originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}`
    : '/trips/demo';

  const activeCorridorTitle = activeTrip
    ? activeTrip.corridorName || `${activeTrip.originName} ➔ ${activeTrip.destinationName}`
    : 'National Highway Corridor';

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
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800">
                {activeCorridorTitle}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-2xl">
              SafarAI Intelligence Core is online. Energy-aware routing, charging telemetry, and diagnostics active.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href={liveHudHref}>
              <Button className="rounded-2xl gap-2 text-xs font-black bg-slate-950 text-cyan-300 hover:bg-slate-900 border border-cyan-500/50 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all">
                <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
                <span>Launch Live HUD</span>
              </Button>
            </Link>
            <Link href={summaryHref}>
              <Button className="rounded-2xl gap-2 text-xs font-black bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 shadow-xs active:scale-95 transition-all">
                <Award className="w-4 h-4 text-emerald-600" />
                <span>ESG Carbon Pass</span>
              </Button>
            </Link>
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
          {/* Action 1: Launch Live HUD */}
          <Link
            href={liveHudHref}
            className="relative overflow-hidden p-5 rounded-3xl bg-[#030712] border-2 border-cyan-500/60 shadow-[0_10px_30px_rgba(6,182,212,0.25)] hover:border-cyan-400 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-cyan-400 mb-3">
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">
                In-Cabin Driving
              </span>
              <div className="p-2 rounded-xl bg-cyan-950 border border-cyan-500/40 text-cyan-300 group-hover:rotate-12 transition-transform">
                <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
              </div>
            </div>
            <div className="text-lg font-black text-white font-display">🚀 Launch Live HUD</div>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Zero-distraction OLED cockpit gauges, turn chimes, and live tracking.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-cyan-400 group-hover:text-cyan-300">
              <span>Enter Cockpit</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Action 2: Plan Multi-Day Trip */}
          <Link
            href="/trips/plan"
            className="p-5 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-white border-2 border-emerald-500/50 shadow-soft-float hover:border-emerald-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-emerald-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Weather-Aware AI
              </span>
              <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 group-hover:rotate-12 transition-transform">
                <Compass className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">🗺️ Plan Multi-Day Trip</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              Elevation regen, verified dhabas, charging stops, and rain swaps.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-emerald-600 group-hover:text-emerald-700">
              <span>Start Trip Setup</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Action 3: Nearest Fast Charger */}
          <Link
            href="/stations"
            className="p-5 rounded-3xl bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-white border-2 border-amber-500/50 shadow-soft-float hover:border-amber-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-amber-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Jio-BP • 4.2 km
              </span>
              <div className="p-2 rounded-xl bg-amber-100 text-amber-700 group-hover:rotate-12 transition-transform">
                <Zap className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">⚡ Nearest Fast Charger</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              60kW DC Fast CCS2 bay open now. 30-min guaranteed reservation.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-amber-700 group-hover:text-amber-800">
              <span>Book Charging Slot</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          {/* Action 4: Highway SOS Panic */}
          <Link
            href="/sos"
            className="p-5 rounded-3xl bg-gradient-to-br from-rose-500/10 via-red-500/5 to-white border-2 border-rose-500/50 shadow-soft-float hover:border-rose-500 hover:scale-[1.02] transition-all duration-300 group"
          >
            <div className="flex items-center justify-between text-rose-600 mb-3">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                24/7 Helpline • 112
              </span>
              <div className="p-2 rounded-xl bg-rose-100 text-rose-700 group-hover:rotate-12 transition-transform">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black text-slate-900 font-display">🛡️ Highway SOS Panic</div>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              1-Tap emergency recovery dispatch, police radar, and mobile fast van.
            </p>
            <div className="mt-4 flex items-center gap-1 text-xs font-bold text-rose-600 group-hover:text-rose-700">
              <span>Open SOS Portal</span>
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
              <span>Active & Upcoming Corridors</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Curated multi-day journeys with real-time SOC, charging stops, and rain-swaps.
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Trip Card 1: Active Planned Journey or Demo */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-soft-float space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {activeTrip ? 'Active Planned Trip' : 'Active Demo'}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs font-semibold text-slate-500">
                    {activeTrip ? `${activeTrip.totalDistanceKm || 164} km` : '2 Days • 164 km'}
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 font-display">
                  {activeTrip ? `${activeTrip.originName} ➔ ${activeTrip.destinationName}` : 'Mumbai ➔ Pune Scenic Odyssey'}
                </h3>
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  {activeTrip
                    ? `Dynamic expressway corridor with verified charging hubs, scenic stops, and rain telemetry.`
                    : 'Western Ghats ascent via Bhor Ghat, Khandala viewpoints & Lonavala rest stop.'}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-slate-400 block">Est. Energy</span>
                <span className="text-sm font-black text-emerald-600">
                  {activeTrip ? `${Math.round((activeTrip.totalDistanceKm || 164) * 0.145 * 10) / 10} kWh` : '24.5 kWh'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Chargers</span>
                <span className="font-black text-slate-900">
                  {activeTrip && (activeTrip.totalDistanceKm || 0) > 300 ? '3+ Fast Hubs' : '1 Stop (60kW)'}
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Weather</span>
                <span className="font-black text-emerald-600 flex items-center gap-1">
                  <CloudSun className="w-3.5 h-3.5" /> Clear (27°C)
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Safety Score</span>
                <span className="font-black text-azure-600">94 / 100</span>
              </div>
            </div>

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
                <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                <span>Live Co-Pilot</span>
              </Link>
            </div>
          </div>

          {/* Trip Card 2: Mumbai to Goa */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-soft-float space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                    Saved Route
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs font-semibold text-slate-500">4 Days • 540 km</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 font-display">
                  Mumbai ➔ Goa Coastal Highway (NH 66)
                </h3>
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  Konkan coastal drive with Kokan dhabas, Chiplun charging hub, and rain-swapped viewpoints.
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-slate-400 block">Est. Energy</span>
                <span className="text-sm font-black text-emerald-600">76.2 kWh</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Chargers</span>
                <span className="font-black text-slate-900">3 Fast Stops</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Weather</span>
                <span className="font-black text-amber-600 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" /> Rain Swapped
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50">
                <span className="text-[10px] text-slate-500 block uppercase">Safety Score</span>
                <span className="font-black text-azure-600">88 / 100</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Link
                href="/trips/plan"
                className="w-full text-center py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Customize & Plan Itinerary
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Consumer EV Driver Metric Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
          <div className="flex items-center justify-between text-azure-600">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Primary Vehicle</span>
            <div className="p-2 rounded-2xl bg-azure-50 text-azure-600"><Zap className="w-5 h-5" /></div>
          </div>
          <div className="text-2xl font-black text-slate-900 font-display truncate">Nexon EV Max</div>
          <p className="text-xs text-slate-600 font-medium">40.5 kWh Pack • 340 km Range</p>
        </div>

        <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
          <div className="flex items-center justify-between text-emerald-600">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Current SOH</span>
            <div className="p-2 rounded-2xl bg-emerald-50 text-emerald-600"><BatteryCharging className="w-5 h-5" /></div>
          </div>
          <div className="text-3xl font-black text-emerald-600 font-display">96.4%</div>
          <p className="text-xs text-emerald-700 font-bold flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Pristine Anode Health
          </p>
        </div>

        <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
          <div className="flex items-center justify-between text-teal-600">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Lifetime Saved</span>
            <div className="p-2 rounded-2xl bg-teal-50 text-teal-600"><Activity className="w-5 h-5" /></div>
          </div>
          <div className="text-3xl font-black text-teal-600 font-display">₹36,400</div>
          <p className="text-xs text-slate-600 font-medium">840 kg CO2 Prevented</p>
        </div>

        <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
          <div className="flex items-center justify-between text-indigo-600">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Total Trips</span>
            <div className="p-2 rounded-2xl bg-indigo-50 text-indigo-600"><Navigation className="w-5 h-5" /></div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-display">24 Completed</div>
          <p className="text-xs text-slate-600 font-medium">3,420 km Telemetry Logged</p>
        </div>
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
              Plan energy-aware EV trips with elevation regen modeling, HVAC auxiliary load calculation, and auto charging stop locks.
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
              Find verified high-speed CCS2/Type 2 chargers with real-time bay occupancy and guaranteed 30-minute slot booking.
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
              <span>Battery Health & SOH Engine</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </h3>
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed font-medium">
              Electrochemical battery health diagnostics, 8-year warranty regression forecast, and personalized preservation coaching.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-black text-teal-600 group-hover:text-teal-700 flex items-center gap-1">
            <span>View SOH Diagnostics</span>
            <span className="group-hover:translate-x-1 transition-transform">&rarr;</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
