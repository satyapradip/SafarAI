'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { User, Sparkles, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/AuthProvider';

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
        {/* Brand & Origami Logo */}
        <Link href="/" className="flex items-center space-x-3 group">
          <div className="relative w-10 h-10 flex items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/40 shadow-sm group-hover:scale-105 transition-all">
            {/* 3D Paper Plane / EV Vector SVG Logo */}
            <svg
              className="w-6 h-6 text-white transform -rotate-12 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 2L11 13" />
              <path d="M22 2L15 22L11 13L2 9L22 2Z" fill="rgba(255,255,255,0.3)" />
            </svg>
          </div>
          <div>
            <span className="text-xl font-extrabold tracking-wider text-white uppercase block leading-none font-display">
              SAFARAI
            </span>
            <span className="text-[10px] font-semibold tracking-widest text-sky-100 uppercase block">
              EV JOURNEY INTELLIGENCE
            </span>
          </div>
        </Link>

        {/* Center Nav Links */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-2 bg-white/10 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/20">
          <Link
            href="/"
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-white bg-white/20 shadow-sm transition"
          >
            Home
          </Link>
          <Link
            href="/routes/planner"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100 hover:text-white hover:bg-white/10 transition"
          >
            Route Planner
          </Link>
          <Link
            href="/stations"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100 hover:text-white hover:bg-white/10 transition"
          >
            Find Chargers
          </Link>
          <Link
            href="/battery"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100 hover:text-white hover:bg-white/10 transition"
          >
            Battery Health
          </Link>
          <Link
            href="/trips"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100 hover:text-white hover:bg-white/10 transition"
          >
            Trip Analytics
          </Link>
          <Link
            href="#pricing"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100 hover:text-white hover:bg-white/10 transition"
          >
            Pricing
          </Link>
          <Link
            href="/sos"
            className="px-3.5 py-1.5 rounded-full text-xs font-medium text-rose-200 hover:text-rose-100 hover:bg-rose-500/20 transition"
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
              className="flex items-center space-x-1.5 px-3 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-semibold backdrop-blur-md transition-all shadow-sm"
              title="Switch demo persona"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Demo Roles</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {demoMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-100 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Select 1-Click Persona
                </div>
                <button
                  onClick={() => handleDemoLogin('DRIVER')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-sky-50 flex items-center justify-between text-slate-800"
                >
                  <span>🚗 EV Driver (Rohan Mehta)</span>
                  {user?.role === 'DRIVER' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('FLEET_MANAGER')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-sky-50 flex items-center justify-between text-slate-800"
                >
                  <span>🏢 Fleet Manager (Aarav Logistics)</span>
                  {user?.role === 'FLEET_MANAGER' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('STATION_ADMIN')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-sky-50 flex items-center justify-between text-slate-800"
                >
                  <span>⚡ Station Admin (VoltPulse CPO)</span>
                  {user?.role === 'STATION_ADMIN' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </button>
                <button
                  onClick={() => handleDemoLogin('SUPPORT_STAFF')}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-sky-50 flex items-center justify-between text-slate-800"
                >
                  <span>🚨 Support Staff (SOS Desk)</span>
                  {user?.role === 'SUPPORT_STAFF' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </button>
              </div>
            )}
          </div>

          {/* User Sign In / Dashboard Pill */}
          {user ? (
            <Link href="/dashboard">
              <Button variant="outline-pill" size="pill" className="gap-2">
                <User className="w-4 h-4" />
                <span>{user.name.split(' ')[0]}</span>
              </Button>
            </Link>
          ) : (
            <Link href="/login">
              <Button variant="outline-pill" size="pill" className="gap-2">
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
