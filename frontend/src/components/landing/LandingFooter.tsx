'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUp } from 'lucide-react';

export function LandingFooter() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer id="footer" className="bg-slate-900 text-slate-400 text-xs border-t border-slate-800/80 pt-16 pb-12 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-800">
          {/* Column 1: Brand & Bio */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" className="flex items-center space-x-3 group">
              <div className="w-9 h-9 flex items-center justify-center rounded-xl bg-azure-600 text-white shadow-md">
                <svg className="w-5 h-5 transform -rotate-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 2L11 13" />
                  <path d="M22 2L15 22L11 13L2 9L22 2Z" fill="rgba(255,255,255,0.3)" />
                </svg>
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-wider text-white uppercase block leading-none font-display">
                  SAFARAI
                </span>
                <span className="text-[9px] font-semibold tracking-widest text-sky-400 uppercase block">
                  EV JOURNEY INTELLIGENCE
                </span>
              </div>
            </Link>

            <p className="text-slate-400 max-w-sm text-xs leading-relaxed">
              Pioneering the future of electric mobility with deterministic range physics, multi-network fast charger
              reservations, predictive battery health, and 24/7 emergency recovery.
            </p>

            {/* Live System Status Indicator */}
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-slate-300 text-[11px]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>12,480+ Charging Bays Online • PostGIS GiST</span>
            </div>
          </div>

          {/* Column 2: Corridors & Exploration */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Exploration</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/routes/planner" className="hover:text-azure-400 transition">
                  Route & Range Planner
                </Link>
              </li>
              <li>
                <Link href="/stations" className="hover:text-azure-400 transition">
                  Station Locator Map
                </Link>
              </li>
              <li>
                <Link href="/trips" className="hover:text-azure-400 transition">
                  Carbon Savings & ESG
                </Link>
              </li>
              <li>
                <Link href="/community" className="hover:text-azure-400 transition">
                  Community Hub
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Portals & Roles */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Role Portals</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/dashboard" className="hover:text-azure-400 transition">
                  Driver Console
                </Link>
              </li>
              <li>
                <Link href="/fleet" className="hover:text-azure-400 transition">
                  Fleet Manager Portal
                </Link>
              </li>
              <li>
                <Link href="/admin/stations" className="hover:text-azure-400 transition">
                  Station Admin (CPO)
                </Link>
              </li>
              <li>
                <Link href="/support/sos-queue" className="hover:text-azure-400 transition">
                  SOS Emergency Desk
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Platform & Support */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Emergency</h4>
            <ul className="space-y-2">
              <li>
                <Link href="/sos" className="text-rose-400 hover:text-rose-300 font-semibold transition">
                  🚨 Instant Roadside SOS
                </Link>
              </li>
              <li>
                <Link href="/battery" className="hover:text-azure-400 transition">
                  Battery SOH Diagnostics
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-azure-400 transition">
                  EV Garage Profile
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-azure-400 transition">
                  System Preferences
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>
            &copy; {new Date().getFullYear()} SafarAI Technologies Inc. All rights reserved. Zero Range Anxiety.
          </div>

          <div className="flex items-center space-x-4">
            <button
              onClick={scrollToTop}
              className="flex items-center space-x-1 hover:text-white transition"
            >
              <span>Back to Top</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
