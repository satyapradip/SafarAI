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
  Settings,
  LifeBuoy,
  ArrowUpRight,
  BatteryCharging,
  ShieldCheck,
} from 'lucide-react';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-8">
      {/* 1-Click Demo Role Switcher Bar */}
      <DemoAccountSwitcher />

      {/* Hero Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 glass-panel p-6 rounded-2xl border border-emerald-500/20">
        <div>
          <div className="flex items-center space-x-3 mb-1">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Welcome back, {user ? user.name : 'EV Pilot'}
            </h1>
            {user && <RoleBadge role={user.role} />}
          </div>
          <p className="text-xs text-slate-400">
            SafarAI Intelligence Core is online. Energy-aware routing, charging telemetry, and diagnostics active.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            href="/routes/planner"
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-semibold text-xs hover:from-emerald-400 hover:to-teal-400 transition-all shadow-lg shadow-emerald-500/20"
          >
            <Navigation className="w-4 h-4 fill-slate-950" />
            <span>Plan New Route</span>
          </Link>
          <Link
            href="/sos"
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-semibold text-xs hover:bg-rose-500/25 transition-all"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>Emergency SOS</span>
          </Link>
        </div>
      </div>

      {/* Role-Specific Metric Overview Cards */}
      {user?.role === 'FLEET_MANAGER' ? (
        // Fleet Manager Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-cyan-500/20">
            <div className="flex items-center justify-between text-cyan-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Fleet Size</span>
              <Building2 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">12 EVs</div>
            <div className="text-[11px] text-cyan-300/80 mt-1">10 on active routes • 2 charging</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-emerald-500/20">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Avg Fleet SOC</span>
              <BatteryCharging className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">74.2%</div>
            <div className="text-[11px] text-emerald-300/80 mt-1">0 vehicles below critical 20%</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-teal-500/20">
            <div className="flex items-center justify-between text-teal-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">CO2 Avoided</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">1,842 kg</div>
            <div className="text-[11px] text-teal-300/80 mt-1">~92 equivalent trees planted</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-indigo-500/20">
            <div className="flex items-center justify-between text-indigo-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Fuel Cost Saved</span>
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">₹84,200</div>
            <div className="text-[11px] text-indigo-300/80 mt-1">Vs. Diesel counterpart fleet</div>
          </div>
        </div>
      ) : user?.role === 'STATION_ADMIN' ? (
        // Station Admin Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-amber-500/20">
            <div className="flex items-center justify-between text-amber-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Managed Stations</span>
              <Settings className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">5 Hubs</div>
            <div className="text-[11px] text-amber-300/80 mt-1">36 Total Charging Bays</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-emerald-500/20">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Available Bays</span>
              <Zap className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">24 / 36</div>
            <div className="text-[11px] text-emerald-300/80 mt-1">66.7% current availability</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-cyan-500/20">
            <div className="flex items-center justify-between text-cyan-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Energy Delivered</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">4,120 kWh</div>
            <div className="text-[11px] text-cyan-300/80 mt-1">Past 7 days across network</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-rose-500/20">
            <div className="flex items-center justify-between text-rose-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Fault Reports</span>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">0 Active</div>
            <div className="text-[11px] text-rose-300/80 mt-1">100% hardware uptime</div>
          </div>
        </div>
      ) : user?.role === 'SUPPORT_STAFF' ? (
        // Support Staff Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-rose-500/20">
            <div className="flex items-center justify-between text-rose-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Active SOS Calls</span>
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">1 Incident</div>
            <div className="text-[11px] text-rose-300/80 mt-1">Khalapur Express (KM 38)</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-emerald-500/20">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Avg Response Time</span>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">2.4 min</div>
            <div className="text-[11px] text-emerald-300/80 mt-1">Well within 5.0m target SLA</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-teal-500/20">
            <div className="flex items-center justify-between text-teal-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Resolved Today</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">4 Drivers</div>
            <div className="text-[11px] text-teal-300/80 mt-1">100% resolution success</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-cyan-500/20">
            <div className="flex items-center justify-between text-cyan-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Online Dispatchers</span>
              <Building2 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">3 On Duty</div>
            <div className="text-[11px] text-cyan-300/80 mt-1">Real-time WebSocket active</div>
          </div>
        </div>
      ) : (
        // Driver Standard Metrics
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-emerald-500/20">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Primary EV SOC</span>
              <BatteryCharging className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">78%</div>
            <div className="text-[11px] text-emerald-300/80 mt-1">~245 km estimated range</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-cyan-500/20">
            <div className="flex items-center justify-between text-cyan-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Battery Health</span>
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">96.4% SOH</div>
            <div className="text-[11px] text-cyan-300/80 mt-1">Optimal cell degradation curve</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-teal-500/20">
            <div className="flex items-center justify-between text-teal-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">CO2 Avoided</span>
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">176.5 kg</div>
            <div className="text-[11px] text-teal-300/80 mt-1">1,240 km driven this month</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-indigo-500/20">
            <div className="flex items-center justify-between text-indigo-400 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Money Saved</span>
              <Zap className="w-5 h-5" />
            </div>
            <div className="text-3xl font-bold text-white">₹7,840</div>
            <div className="text-[11px] text-indigo-300/80 mt-1">Vs. Petrol equivalent fuel</div>
          </div>
        </div>
      )}

      {/* Module Quick-Navigation Grid */}
      <div>
        <h3 className="text-base font-bold text-white mb-4">Core Platform Modules</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Link
            href="/routes/planner"
            className="glass-panel-hover p-6 rounded-2xl border border-slate-800 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-110 transition-transform">
                <Navigation className="w-6 h-6" />
              </div>
              <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-emerald-400 transition-colors" />
            </div>
            <h4 className="text-base font-semibold text-white mb-1.5">Route & Range Planner</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Deterministic terrain, kinetic drag, and HVAC-aware routing with automated PostGIS charging stop insertions.
            </p>
          </Link>

          <Link
            href="/stations"
            className="glass-panel-hover p-6 rounded-2xl border border-slate-800 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 group-hover:scale-110 transition-transform">
                <MapPin className="w-6 h-6" />
              </div>
              <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-cyan-400 transition-colors" />
            </div>
            <h4 className="text-base font-semibold text-white mb-1.5">Charging Station Locator</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Spatial radius discovery on PostGIS GiST indexes with live socket occupancy push and 30-min slot booking.
            </p>
          </Link>

          <Link
            href="/battery"
            className="glass-panel-hover p-6 rounded-2xl border border-slate-800 group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 rounded-xl bg-teal-500/10 text-teal-400 group-hover:scale-110 transition-transform">
                <Activity className="w-6 h-6" />
              </div>
              <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-teal-400 transition-colors" />
            </div>
            <h4 className="text-base font-semibold text-white mb-1.5">Battery Health & Diagnostics</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Pure-TypeScript SohEstimator tracking C-rate fast charging, thermal stress curves, and longevity tips.
            </p>
          </Link>
        </div>
      </div>
    </div>
  );
}
