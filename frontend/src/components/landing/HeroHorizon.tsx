'use client';

import React from 'react';
import Link from 'next/link';
import { Send, Sparkles, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function HeroHorizon() {
  return (
    <div className="relative pt-8 pb-28 lg:pb-36 overflow-hidden">
      {/* Multi-layered Atmospheric Cloud Formations & Radial Sunburst */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-b from-white/15 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute -top-20 right-10 w-[500px] h-[500px] bg-cyan-300/20 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-96 h-96 bg-blue-400/20 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Subtle Atmospheric Cloud Shapes */}
      <div className="absolute bottom-0 inset-x-0 h-40 opacity-30 pointer-events-none select-none">
        <svg viewBox="0 0 1440 200" fill="none" className="w-full h-full preserve-3d">
          <path
            d="M 0,160 C 200,120 350,180 500,140 C 650,100 800,160 1000,130 C 1200,100 1350,150 1440,140 L 1440,200 L 0,200 Z"
            fill="url(#cloudGrad1)"
          />
          <path
            d="M 0,175 C 250,150 450,190 700,160 C 950,130 1150,180 1440,165 L 1440,200 L 0,200 Z"
            fill="url(#cloudGrad2)"
          />
          <defs>
            <linearGradient id="cloudGrad1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="cloudGrad2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Hero Content */}
          <div className="lg:col-span-7 space-y-6 text-left">
            {/* Top Pill Badge with Shimmer */}
            <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-white/20 backdrop-blur-xl border border-white/40 text-white text-xs font-semibold shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              <span>SafarAI EV Journey Intelligence 2.0</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white uppercase leading-[1.05] font-display drop-shadow-[0_4px_12px_rgba(0,30,80,0.25)]">
              DRIVE BEYOND <br />
              <span className="text-sky-100">ALL BOUNDARIES</span>
            </h1>

            {/* Script Subheader */}
            <p className="text-2xl sm:text-3xl text-sky-100 font-script tracking-wide italic drop-shadow-sm">
              Zero Range Anxiety. Guaranteed Power. Pure Freedom.
            </p>

            {/* Subtext description */}
            <p className="text-sm sm:text-base text-sky-100/95 max-w-xl font-normal leading-relaxed">
              Deterministic physics-based energy routing, 30-minute guaranteed fast charging bay reservations,
              predictive battery health diagnostics, and 24/7 roadside emergency recovery.
            </p>

            {/* CTA Buttons */}
            <div className="pt-3 flex flex-wrap items-center gap-4">
              <Link href="/routes/planner">
                <Button
                  size="pill"
                  className="bg-white text-azure-600 hover:bg-sky-50 shadow-[0_12px_28px_rgba(0,30,90,0.25)] hover:shadow-[0_16px_36px_rgba(0,30,90,0.35)] px-8 py-6 text-sm font-bold gap-2 group transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>Plan Smart Energy Route</span>
                  <Send className="w-4 h-4 text-azure-600 group-hover:translate-x-1 group-hover:-translate-y-0.5 transition-transform" />
                </Button>
              </Link>
              <Link href="/stations">
                <Button
                  variant="outline-pill"
                  size="pill"
                  className="px-6 py-6 text-sm font-semibold gap-2 border-white/50 bg-white/10 hover:bg-white/20 backdrop-blur-xl shadow-sm"
                >
                  <Zap className="w-4 h-4 text-emerald-300" />
                  <span>Find 12,000+ Fast Chargers</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Right Hero: 3D Origami Vector Plane & Polyhedral Landmarks */}
          <div className="lg:col-span-5 relative flex items-center justify-center">
            {/* SVG Flight Loop Path with animated dash */}
            <svg
              className="absolute -top-14 -left-14 w-[120%] h-[120%] pointer-events-none opacity-70"
              viewBox="0 0 400 300"
              fill="none"
            >
              <path
                d="M 40,230 C 110,290 290,250 250,135 C 215,45 110,80 145,185 C 180,250 330,190 385,75"
                stroke="url(#flightGrad)"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
              />
              <defs>
                <linearGradient id="flightGrad" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#ffffff" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#bae6fd" stopOpacity="1" />
                </linearGradient>
              </defs>
            </svg>

            {/* 3D Paper Plane Canvas with Ambient Occlusion */}
            <div className="relative w-full max-w-[440px] aspect-square flex items-center justify-center animate-float-slow">
              {/* Soaring 3D Origami Paper Plane with Gradient Lighting */}
              <div className="relative z-20 w-60 h-60 sm:w-72 sm:h-72 drop-shadow-[0_30px_45px_rgba(0,35,95,0.40)]">
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  <defs>
                    <linearGradient id="planeTopWing" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#ffffff" />
                      <stop offset="100%" stopColor="#f1f5f9" />
                    </linearGradient>
                    <linearGradient id="planeBottomWing" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f8fafc" />
                      <stop offset="100%" stopColor="#cbd5e1" />
                    </linearGradient>
                    <linearGradient id="planeCenterCrease" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#e2e8f0" />
                      <stop offset="100%" stopColor="#94a3b8" />
                    </linearGradient>
                    <linearGradient id="planeKeelFold" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#94a3b8" />
                      <stop offset="100%" stopColor="#64748b" />
                    </linearGradient>
                  </defs>

                  {/* Top wing facet (light source top-left) */}
                  <polygon points="18,75 185,15 105,120" fill="url(#planeTopWing)" />
                  {/* Bottom wing facet */}
                  <polygon points="105,120 185,15 125,185" fill="url(#planeBottomWing)" />
                  {/* Center crease shadow facet */}
                  <polygon points="18,75 105,120 72,142" fill="url(#planeCenterCrease)" />
                  {/* Inner keel fold */}
                  <polygon points="72,142 105,120 125,185" fill="url(#planeKeelFold)" />
                </svg>
              </div>

              {/* Low-Poly Geometric Origami Landscape at Base */}
              <div className="absolute bottom-2 inset-x-0 h-40 z-10 flex items-end justify-between px-3 opacity-90 pointer-events-none">
                {/* Origami Tower 1 */}
                <svg viewBox="0 0 60 130" className="w-16 h-32 drop-shadow-md">
                  <polygon points="30,5 20,45 40,45" fill="#ffffff" />
                  <polygon points="20,45 10,95 30,95" fill="#e2e8f0" />
                  <polygon points="30,95 50,95 40,45" fill="#cbd5e1" />
                  <polygon points="10,95 0,130 30,130" fill="#f8fafc" />
                  <polygon points="30,130 60,130 50,95" fill="#e2e8f0" />
                </svg>

                {/* Origami Hypercharge Tower with Solar Cap */}
                <svg viewBox="0 0 45 150" className="w-12 h-36 drop-shadow-md">
                  <polygon points="22,0 12,30 32,30" fill="#ffffff" />
                  <polygon points="12,30 12,150 22,150" fill="#f1f5f9" />
                  <polygon points="22,30 32,30 32,150 22,150" fill="#cbd5e1" />
                  <circle cx="22" cy="45" r="4.5" fill="#00f2fe" />
                </svg>

                {/* Origami Electric Arc Sail */}
                <svg viewBox="0 0 65 160" className="w-18 h-40 drop-shadow-md">
                  <path d="M 10,160 Q 15,35 48,10 L 48,160 Z" fill="#ffffff" />
                  <path d="M 26,160 Q 30,65 48,38 L 48,160 Z" fill="#cbd5e1" />
                  <line x1="10" y1="160" x2="48" y2="10" stroke="#94a3b8" strokeWidth="1.5" />
                </svg>

                {/* Mountain Elevation Peaks with Downhill Gradient */}
                <svg viewBox="0 0 90 90" className="w-24 h-24 drop-shadow-md">
                  <polygon points="45,10 10,90 75,90" fill="#ffffff" />
                  <polygon points="45,10 75,90 65,90" fill="#cbd5e1" />
                  <polygon points="70,40 55,90 90,90" fill="#f1f5f9" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
