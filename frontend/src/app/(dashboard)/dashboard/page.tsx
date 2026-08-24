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
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* 1-Click Demo Role Switcher Bar */}
      <DemoAccountSwitcher />

      {/* Hero Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-6 sm:p-8 rounded-3xl bg-white border border-slate-100 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)]">
        <div>
          <div className="flex items-center space-x-3 mb-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
              Welcome back, {user ? user.name : 'EV Pilot'}
            </h1>
            {user && <RoleBadge role={user.role} />}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            SafarAI Intelligence Core is online. Energy-aware routing, charging telemetry, and diagnostics active.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/routes/planner">
            <Button className="rounded-2xl gap-2 text-xs font-extrabold bg-azure-600 hover:bg-azure-700 text-white shadow-lg shadow-azure-600/25">
              <Navigation className="w-4 h-4" />
              <span>Plan New Route</span>
            </Button>
          </Link>
          <Link href="/sos">
            <Button variant="outline" className="rounded-2xl gap-2 text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              <span>Emergency SOS</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Role-Specific Metric Overview Cards */}
      {user?.role === 'FLEET_MANAGER' ? (
        // Fleet Manager Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-azure-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Fleet Size</span>
              <Building2 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">12 EVs</div>
            <p className="text-[11px] text-slate-500 font-medium">10 on active routes • 2 charging</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-emerald-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Avg Fleet SOC</span>
              <BatteryCharging className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-600 font-display">74.2%</div>
            <p className="text-[11px] text-slate-500 font-medium">0 vehicles below critical 20%</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-teal-600">
              <span className="text-xs font-bold text-slate-400 uppercase">CO2 Avoided</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-teal-600 font-display">1,842 kg</div>
            <p className="text-[11px] text-slate-500 font-medium">~92 equivalent trees planted</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-indigo-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Fuel Cost Saved</span>
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">₹84,200</div>
            <p className="text-[11px] text-slate-500 font-medium">Vs. Diesel counterpart fleet</p>
          </div>
        </div>
      ) : user?.role === 'STATION_ADMIN' ? (
        // Station Admin Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-azure-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Managed Hubs</span>
              <MapPin className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">8 Hubs</div>
            <p className="text-[11px] text-slate-500 font-medium">48 Active Charging Bays</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-emerald-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Live Occupancy</span>
              <Zap className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-600 font-display">68%</div>
            <p className="text-[11px] text-slate-500 font-medium">32/48 Bays Currently Active</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-amber-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Today Revenue</span>
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">₹42,850</div>
            <p className="text-[11px] text-slate-500 font-medium">2,142 kWh Energy Delivered</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-teal-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Hardware Uptime</span>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">99.8%</div>
            <p className="text-[11px] text-emerald-600 font-bold">Zero active hardware faults</p>
          </div>
        </div>
      ) : (
        // Standard Driver Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-azure-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Primary Vehicle</span>
              <Zap className="w-5 h-5" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 font-display truncate">Nexon EV Max</div>
            <p className="text-[11px] text-slate-500 font-medium">40.5 kWh Pack • 340 km Range</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-emerald-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Current SOH</span>
              <BatteryCharging className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-600 font-display">96.4%</div>
            <p className="text-[11px] text-emerald-600 font-bold">Pristine Anode Health</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-teal-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Lifetime Saved</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-teal-600 font-display">₹36,400</div>
            <p className="text-[11px] text-slate-500 font-medium">840 kg CO2 Prevented</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-indigo-600">
              <span className="text-xs font-bold text-slate-400 uppercase">Total Trips</span>
              <Navigation className="w-5 h-5" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">24 Completed</div>
            <p className="text-[11px] text-slate-500 font-medium">3,420 km Telemetry Logged</p>
          </div>
        </div>
      )}

      {/* Main Feature Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          href="/routes/planner"
          className="p-6 rounded-3xl bg-white border border-slate-100 shadow-[0_10px_25px_-5px_rgba(0,50,120,0.06)] hover:border-azure-500/40 hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
              <Navigation className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 font-display flex items-center justify-between">
              <span>Topographic Route Planner</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-azure-600 transition-colors" />
            </h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Plan energy-aware EV trips with elevation regen modeling, HVAC auxiliary load calculation, and auto charging stop locks.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-extrabold text-azure-600">
            Launch Planner &rarr;
          </div>
        </Link>

        <Link
          href="/stations"
          className="p-6 rounded-3xl bg-white border border-slate-100 shadow-[0_10px_25px_-5px_rgba(0,50,120,0.06)] hover:border-emerald-500/40 hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
              <MapPin className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 font-display flex items-center justify-between">
              <span>Charging Station Locator</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Find verified high-speed CCS2/Type 2 chargers with real-time bay occupancy and guaranteed 30-minute slot booking.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-extrabold text-emerald-600">
            Find Chargers &rarr;
          </div>
        </Link>

        <Link
          href="/battery"
          className="p-6 rounded-3xl bg-white border border-slate-100 shadow-[0_10px_25px_-5px_rgba(0,50,120,0.06)] hover:border-teal-500/40 hover:shadow-md transition-all flex flex-col justify-between group"
        >
          <div>
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
              <BatteryCharging className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 font-display flex items-center justify-between">
              <span>Battery Health & SOH Engine</span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Electrochemical battery health diagnostics, 8-year warranty regression forecast, and personalized preservation coaching.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs font-extrabold text-teal-600">
            View SOH Diagnostics &rarr;
          </div>
        </Link>
      </div>
    </div>
  );
}
