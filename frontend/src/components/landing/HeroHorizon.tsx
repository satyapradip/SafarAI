'use client';

import React from 'react';
import Link from 'next/link';
import { Send, Sparkles, Zap, Navigation, ArrowUpRight, ShieldCheck, BatteryCharging } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * SafarAI Hero Horizon Component
 * Features Neo-Brutalist Glassmorphic Travel Showcase with high-contrast typography,
 * real-time EV telemetry cards, and multi-layer spatial depth.
 */
export function HeroHorizon() {
  return (
    <div className="relative pt-6 pb-24 lg:pb-32 overflow-hidden">
      {/* Background Radial Glow & Atmosphere */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1100px] h-[550px] bg-gradient-to-b from-white/20 via-sky-300/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute -top-24 right-10 w-[550px] h-[550px] bg-cyan-400/20 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-96 h-96 bg-amber-200/15 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Subtle Atmospheric Cloud Shapes */}
      <div className="absolute bottom-0 inset-x-0 h-32 opacity-25 pointer-events-none select-none">
        <svg viewBox="0 0 1440 200" fill="none" className="w-full h-full">
          <path
            d="M 0,160 C 200,120 350,180 500,140 C 650,100 800,160 1000,130 C 1200,100 1350,150 1440,140 L 1440,200 L 0,200 Z"
            fill="#ffffff"
          />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Hero Content */}
          <div className="lg:col-span-7 space-y-6 text-left">
            {/* Top Pill Badge with Neo-Brutalist Border */}
            <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-white text-slate-900 border-2 border-slate-900 text-xs font-black shadow-neo-sm">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
              <span>SafarAI 2.0 • Intelligent EV Journey Platform</span>
            </div>

            {/* Main Headline with High-Contrast Typography */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white uppercase leading-[1.02] font-display drop-shadow-[0_4px_16px_rgba(0,30,80,0.30)]">
              DRIVE BEYOND <br />
              <span className="text-amber-200 drop-shadow-md">ALL BOUNDARIES</span>
            </h1>

            {/* Script Subheader */}
            <p className="text-2xl sm:text-3xl text-sky-100 font-script tracking-wide italic drop-shadow-sm">
              Zero Range Anxiety. Guaranteed Power. Pure Freedom.
            </p>

            {/* Subtext description */}
            <p className="text-sm sm:text-base text-sky-50 max-w-xl font-medium leading-relaxed drop-shadow-xs">
              Deterministic physics-based energy routing, 30-minute guaranteed fast charging slot reservations,
              predictive battery health diagnostics, and 24/7 roadside emergency recovery across India.
            </p>

            {/* Tactile Neo-Brutalist Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-3.5 sm:gap-4">
              <Link href="/routes/planner">
                <Button
                  variant="neo-emerald"
                  size="pill"
                  className="px-7 py-6 text-sm font-black gap-2 shadow-neo group transition-all transform"
                >
                  <span>Plan Smart Energy Route</span>
                  <Send className="w-4 h-4 text-slate-950 group-hover:translate-x-1 group-hover:-translate-y-0.5 transition-transform" />
                </Button>
              </Link>

              <Link href="/stations">
                <Button
                  variant="neo-outline"
                  size="pill"
                  className="px-6 py-6 text-sm font-black gap-2 shadow-neo hover:bg-beige-50"
                >
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Explore 14,200+ Fast Chargers</span>
                </Button>
              </Link>
            </div>

            {/* Key Trust Signals */}
            <div className="pt-2 flex flex-wrap items-center gap-6 text-xs font-bold text-sky-100">
              <div className="flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <span>99.8% Charger Uptime SLA</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <BatteryCharging className="w-4 h-4 text-amber-300" />
                <span>8-Year Warranty SOH Engine</span>
              </div>
            </div>
          </div>

          {/* Right Hero: Layered EV Travel Showcase & Live Telemetry Glass Cards */}
          <div className="lg:col-span-5 relative flex items-center justify-center">
            {/* Ambient Shadow Layer */}
            <div className="relative w-full max-w-[460px] perspective-1000">
              {/* Primary Travel Card with Real EV Journey Imagery */}
              <div className="relative rounded-3xl bg-white p-3 border-2 border-slate-900 shadow-neo-lg overflow-hidden group">
                {/* Visual Travel Banner with EV Highway Photography */}
                <div className="relative h-64 sm:h-72 w-full rounded-2xl overflow-hidden bg-slate-900">
                  {/* High Quality EV Scenic Roadtrip Imagery via Unsplash Web Asset */}
                  <img
                    src="https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=900&q=80"
                    alt="Scenic EV Highway Coastal Route"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                    loading="eager"
                  />

                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                  {/* Live Status Chip on Image */}
                  <div className="absolute top-3 left-3 flex items-center space-x-2 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-slate-900/10 text-slate-950 text-[10px] font-black shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    <span>MUMBAI → GOA EXPRESSWAY</span>
                  </div>

                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-slate-900/80 backdrop-blur-md border border-white/20 text-white text-[10px] font-bold">
                    587 km
                  </div>

                  {/* Bottom HUD inside Image */}
                  <div className="absolute bottom-3 inset-x-3 p-3 rounded-xl bg-slate-900/85 backdrop-blur-md border border-white/15 text-white flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-sky-200 font-bold uppercase">Estimated Arrival SOC</div>
                      <div className="text-base font-black text-white font-display">42% • 2 Fast Stops</div>
                    </div>
                    <Link
                      href="/routes/planner"
                      className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black flex items-center space-x-1 shadow-sm transition"
                    >
                      <span>Simulate</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Lower Card Bar: Live Fast Charging Telemetry */}
                <div className="mt-3 px-2 py-1 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 font-black">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900">Tata Power EZ • Lonavala</div>
                      <div className="text-[10px] text-slate-500 font-bold">Slot Locked: Bay #04</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      120 kW CCS2
                    </span>
                  </div>
                </div>
              </div>

              {/* Floating Spatial Badge: Top Right */}
              <div className="absolute -top-4 -right-4 sm:-right-6 bg-white p-3 rounded-2xl border-2 border-slate-900 shadow-neo antigravity-float-slow hidden sm:flex items-center space-x-2.5 z-20">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
                  <Navigation className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">+18% Downhill Regen</div>
                  <div className="text-[10px] text-slate-500 font-bold">Khandala Ghats Physics</div>
                </div>
              </div>

              {/* Floating Spatial Badge: Bottom Left */}
              <div className="absolute -bottom-5 -left-4 sm:-left-6 bg-slate-900 text-white p-3 rounded-2xl border-2 border-slate-900 shadow-neo antigravity-float-reverse hidden sm:flex items-center space-x-2.5 z-20">
                <div className="p-2 rounded-xl bg-emerald-400 text-slate-950 font-black">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-white">Guaranteed Bay Lock</div>
                  <div className="text-[10px] text-slate-300 font-bold">30-Min Hold Security</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
