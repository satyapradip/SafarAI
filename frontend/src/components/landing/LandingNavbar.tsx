'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { User, Sparkles, ChevronDown, Check, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/AuthProvider';

/**
 * SafarAI Landing Navbar
 * Neo-Brutalist & Glassmorphic Navigation with 1-Click Role Switcher
 */
export function LandingNavbar() {
  const { user, login } = useAuth();
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);

  const handleDemoLogin = async (role: 'DRIVER' | 'FLEET_MANAGER' | 'STATION_ADMIN' | 'SUPPORT_STAFF') => {
    setDemoMenuOpen(false);
    const emails: Record<string, string> = {
      DRIVER: 'driver@safarai.io',
      FLEET_MANAGER: 'fleet@safarai.io',
      STATION_ADMIN: 'cpo@safarai.io',
      SUPPORT_STAFF: 'support@safarai.io',
    };
    try {
      await login(emails[role], 'Demo@123456');
    } catch (e) {
      console.error('Demo login error', e);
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
              EV JOURNEY INTELLIGENCE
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
            href="#pricing"
            className="px-3.5 py-1.5 rounded-full text-xs font-bold text-sky-100 hover:text-white hover:bg-white/15 transition"
          >
            Pricing
          </Link>
          <Link
            href="/sos"
            className="px-3.5 py-1.5 rounded-full text-xs font-black text-rose-200 hover:text-white hover:bg-rose-500/30 transition"
          >
            🚨 SOS
          </Link>
        </nav>

        {/* Right Actions: Quick Demo Switcher + Sign In */}
        <div className="flex items-center space-x-3">
          {/* Quick 1-Click Demo Menu */}
          <div className="relative">
            <button
              onClick={() => setDemoMenuOpen(!demoMenuOpen)}
              className="btn-neo-press flex items-center space-x-1.5 px-3.5 py-2 rounded-full bg-white text-slate-900 border-2 border-slate-900 text-xs font-black shadow-neo-sm transition-all"
              title="Switch demo persona"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Demo Roles</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-700" />
            </button>

            {demoMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white text-slate-900 shadow-neo-lg border-2 border-slate-900 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-3 py-1.5 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  Select 1-Click Persona
                </div>
                <button
                  onClick={() => handleDemoLogin('DRIVER')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-beige-100 flex items-center justify-between text-slate-900 transition"
                >
                  <span>🚗 EV Driver (Rohan Mehta)</span>
                  {user?.role === 'DRIVER' && <Check className="w-3.5 h-3.5 text-emerald-600 font-bold" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('FLEET_MANAGER')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-beige-100 flex items-center justify-between text-slate-900 transition"
                >
                  <span>🏢 Fleet Manager (Aarav Logistics)</span>
                  {user?.role === 'FLEET_MANAGER' && <Check className="w-3.5 h-3.5 text-emerald-600 font-bold" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('STATION_ADMIN')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-beige-100 flex items-center justify-between text-slate-900 transition"
                >
                  <span>⚡ Station Admin (VoltPulse CPO)</span>
                  {user?.role === 'STATION_ADMIN' && <Check className="w-3.5 h-3.5 text-emerald-600 font-bold" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('SUPPORT_STAFF')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-beige-100 flex items-center justify-between text-slate-900 transition"
                >
                  <span>🚨 Support Staff (SOS Desk)</span>
                  {user?.role === 'SUPPORT_STAFF' && <Check className="w-3.5 h-3.5 text-emerald-600 font-bold" />}
                </button>
              </div>
            )}
          </div>

          {/* User Sign In / Dashboard Pill */}
          {user ? (
            <Link href="/dashboard">
              <Button variant="neo-emerald" size="pill" className="gap-2 text-xs">
                <User className="w-4 h-4" />
                <span>{user.name.split(' ')[0]} (Console)</span>
              </Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button variant="neo-azure" size="pill" className="gap-2 text-xs">
                <span>Sign In</span>
                <User className="w-4 h-4" />
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
