'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { User, Sparkles, Zap, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/AuthProvider';

/**
 * SafarAI Landing Navbar
 * Neo-Brutalist & Glassmorphic Navigation with 1-Click Demo Explorer Access
 */
export function LandingNavbar() {
  const { user, loginAsDemoTraveler } = useAuth();
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  const handleDemoExplorerLogin = async () => {
    setIsDemoLoading(true);
    try {
      await loginAsDemoTraveler();
    } catch (e) {
      console.error('Demo login error', e);
    } finally {
      setIsDemoLoading(false);
    }
  };

  return (
    <header className="relative z-50 w-full px-4 sm:px-8 py-4">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand & Tactile Logo */}
        <Link href="/" className="flex items-center space-x-3 group">
          <div className="relative w-10 h-10 flex items-center justify-center rounded-2xl bg-white text-slate-900 border-2 border-slate-900 shadow-neo-sm group-hover:scale-105 transition-all">
            <Zap className="w-5 h-5 fill-azure-600 text-slate-900" />
          </div>
          <div>
            <span className="text-xl font-black tracking-wider text-white uppercase block leading-none font-display">
              SAFAR<span className="text-emerald-300">AI</span>
            </span>
            <span className="text-[10px] font-bold tracking-widest text-sky-100 uppercase block">
              JOURNEY INTELLIGENCE
            </span>
          </div>
        </Link>

        {/* Center Nav Links */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-1.5 bg-slate-900/40 backdrop-blur-xl px-4 py-1.5 rounded-full border-2 border-white/25 shadow-lg">
          <Link
            href="/"
            className="px-3.5 py-1.5 rounded-full text-xs font-bold text-slate-950 bg-white shadow-xs transition"
          >
            Home
          </Link>
          <Link
            href="/trips/plan"
            className="px-3.5 py-1.5 rounded-full text-xs font-black text-slate-950 bg-emerald-400 hover:bg-emerald-300 shadow-sm transition flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" /> Plan Trip
          </Link>
          <Link
            href="/routes/planner"
            className="px-3.5 py-1.5 rounded-full text-xs font-bold text-sky-100 hover:text-white hover:bg-white/15 transition"
          >
            Route Planner
          </Link>
          <Link
            href="/stations"
            className="px-3.5 py-1.5 rounded-full text-xs font-bold text-sky-100 hover:text-white hover:bg-white/15 transition"
          >
            Find Chargers
          </Link>
          <Link
            href="/battery"
            className="px-3.5 py-1.5 rounded-full text-xs font-bold text-sky-100 hover:text-white hover:bg-white/15 transition"
          >
            Battery Health
          </Link>
          <Link
            href="/trips/demo/live"
            className="px-3.5 py-1.5 rounded-full text-xs font-black text-cyan-200 hover:text-white hover:bg-cyan-500/30 transition flex items-center gap-1 border border-cyan-400/40 shadow-xs"
            title="Launch Live In-Cabin Co-Pilot HUD"
          >
            <Zap className="w-3.5 h-3.5 text-cyan-300" />
            <span>Co-Pilot HUD</span>
          </Link>
          <Link
            href="/sos"
            className="px-3.5 py-1.5 rounded-full text-xs font-black text-rose-200 hover:text-white hover:bg-rose-500/30 transition"
          >
            🚨 SOS
          </Link>
        </nav>

        {/* Right Actions: 1-Click Demo Explorer + Sign In */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Quick 1-Click Demo Explorer Pill */}
          {!user && (
            <button
              onClick={handleDemoExplorerLogin}
              disabled={isDemoLoading}
              className="btn-neo-press flex items-center space-x-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-emerald-400 text-slate-950 border-2 border-slate-900 text-xs font-black shadow-neo-sm hover:bg-emerald-300 transition-all min-h-[38px]"
              title="Instantly explore SafarAI as a traveler"
            >
              <Sparkles className="w-3.5 h-3.5 text-slate-950" />
              <span>{isDemoLoading ? 'Entering...' : '⚡ Demo Explorer'}</span>
            </button>
          )}

          {/* User Sign In / Dashboard Pill */}
          {user ? (
            <Link href="/dashboard">
              <Button variant="neo-emerald" size="pill" className="gap-2 text-xs min-h-[38px]">
                <User className="w-4 h-4" />
                <span>{user.name.split(' ')[0]}</span>
              </Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button variant="neo" size="pill" className="gap-2 text-xs min-h-[38px]">
                <span>Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
