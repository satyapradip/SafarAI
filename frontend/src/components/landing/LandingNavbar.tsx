'use client';

import React from 'react';
import Link from 'next/link';
import { User, Sparkles, Zap, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/AuthProvider';

/**
 * SafarAI Landing Navbar
 * Neo-Brutalist & Glassmorphic Navigation. Demo entry points are not exposed (decision D-6).
 */
export function LandingNavbar() {
  const { user } = useAuth();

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
            href="/sos"
            className="px-3.5 py-1.5 rounded-full text-xs font-black text-rose-200 hover:text-white hover:bg-rose-500/30 transition"
          >
            🚨 Emergency
          </Link>
        </nav>

        {/* Right Actions: Sign In */}
        <div className="flex items-center space-x-2 sm:space-x-3">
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
