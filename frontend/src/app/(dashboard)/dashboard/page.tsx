'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { DemoAccountSwitcher } from '@/components/shared/DemoAccountSwitcher';
import { RoleBadge } from '@/components/shared/RoleBadge';
import {
  Navigation,
  MapPin,
  Activity,
  BarChart3,
  AlertTriangle,
  Zap,
  Building2,
  ArrowUpRight,
  BatteryCharging,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* 1-Click Demo Role Switcher Bar */}
      <DemoAccountSwitcher />

      {/* Hero Welcome Header with Antigravity Glassmorphism */}
      <div className="relative overflow-hidden p-6 sm:p-8 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-azure-100/60 via-sky-50/40 to-transparent rounded-bl-full pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div>
            <div className="flex items-center space-x-3 mb-1.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Welcome back, {user ? user.name : 'EV Pilot'}
              </h1>
              {user && <RoleBadge role={user.role} />}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-2xl">
              SafarAI Intelligence Core is online. Energy-aware routing, charging telemetry, and diagnostics active.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/routes/planner">
              <Button className="rounded-2xl gap-2 text-xs font-black bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white shadow-lg shadow-azure-600/25 active:scale-95 transition-all">
                <Navigation className="w-4 h-4" />
                <span>Plan New Route</span>
              </Button>
            </Link>
            <Link href="/sos">
              <Button variant="outline" className="rounded-2xl gap-2 text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300 active:scale-95 transition-all">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <span>Emergency SOS</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Role-Specific Metric Overview Cards */}
      {user?.role === 'FLEET_MANAGER' ? (
        // Fleet Manager Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-azure-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Fleet Size</span>
              <div className="p-2 rounded-2xl bg-azure-50 text-azure-600"><Building2 className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-slate-900 font-display">12 EVs</div>
            <p className="text-xs text-slate-600 font-medium">10 on active routes • 2 charging</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-emerald-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Avg Fleet SOC</span>
              <div className="p-2 rounded-2xl bg-emerald-50 text-emerald-600"><BatteryCharging className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-emerald-600 font-display">74.2%</div>
            <p className="text-xs text-slate-600 font-medium">0 vehicles below critical 20%</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-teal-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">CO2 Avoided</span>
              <div className="p-2 rounded-2xl bg-teal-50 text-teal-600"><Activity className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-teal-600 font-display">1,842 kg</div>
            <p className="text-xs text-slate-600 font-medium">~92 equivalent trees planted</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-indigo-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Fuel Cost Saved</span>
              <div className="p-2 rounded-2xl bg-indigo-50 text-indigo-600"><BarChart3 className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-slate-900 font-display">₹84,200</div>
            <p className="text-xs text-slate-600 font-medium">Vs. Diesel counterpart fleet</p>
          </div>
        </div>
      ) : user?.role === 'STATION_ADMIN' ? (
        // Station Admin Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-azure-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Managed Hubs</span>
              <div className="p-2 rounded-2xl bg-azure-50 text-azure-600"><MapPin className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-slate-900 font-display">8 Hubs</div>
            <p className="text-xs text-slate-600 font-medium">48 Active Charging Bays</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-emerald-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Live Occupancy</span>
              <div className="p-2 rounded-2xl bg-emerald-50 text-emerald-600"><Zap className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-emerald-600 font-display">68%</div>
            <p className="text-xs text-slate-600 font-medium">32/48 Bays Currently Active</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-amber-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Today Revenue</span>
              <div className="p-2 rounded-2xl bg-amber-50 text-amber-600"><BarChart3 className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-slate-900 font-display">₹42,850</div>
            <p className="text-xs text-slate-600 font-medium">2,142 kWh Energy Delivered</p>
          </div>

          <div className="antigravity-card p-6 rounded-3xl bg-white border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex items-center justify-between text-teal-600">
              <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Hardware Uptime</span>
              <div className="p-2 rounded-2xl bg-teal-50 text-teal-600"><ShieldCheck className="w-5 h-5" /></div>
            </div>
            <div className="text-3xl font-black text-slate-900 font-display">99.8%</div>
            <p className="text-xs text-emerald-600 font-bold">Zero active hardware faults</p>
          </div>
        </div>
      ) : (
        // Standard Driver Metrics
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
      )}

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
