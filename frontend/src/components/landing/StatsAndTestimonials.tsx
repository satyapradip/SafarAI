'use client';

import React from 'react';
import { Zap, MapPin, ShieldAlert, Quote, CheckCircle2 } from 'lucide-react';

export function StatsAndTestimonials() {
  const stats = [
    // R0: product facts, not invented usage statistics.
    { value: 'Code', unit: 'not AI', label: 'Energy & Range Math', icon: <MapPin className="w-5 h-5 text-white" /> },
    { value: 'Sourced', unit: 'labels', label: 'Charging Station Data', icon: <Zap className="w-5 h-5 text-white" /> },
    { value: 'Unknown', unit: 'stays unknown', label: 'No Invented Values', icon: <CheckCircle2 className="w-5 h-5 text-white" /> },
    { value: '112', unit: 'one tap', label: 'National Emergency Number', icon: <ShieldAlert className="w-5 h-5 text-white" /> },
  ];

  return (
    <section className="py-10 max-w-7xl mx-auto px-4 sm:px-8">
      {/* Full-width Sky-to-Azure Banner with Deep Glow */}
      <div className="rounded-[2.5rem] bg-gradient-to-r from-azure-600 via-blue-600 to-sky-600 p-6 sm:p-12 shadow-[0_20px_50px_-10px_rgba(0,50,150,0.3)] text-white relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
          {/* Left: 4 Stats Columns */}
          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-6 text-center sm:text-left">
            {stats.map((st, idx) => (
              <div key={idx} className="space-y-2 flex flex-col items-center sm:items-start">
                <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shadow-sm">
                  {st.icon}
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display">
                    {st.value}
                  </div>
                  <div className="text-[10px] text-sky-200 font-bold uppercase tracking-wider">
                    {st.unit}
                  </div>
                </div>
                <div className="text-xs text-sky-100 font-medium">
                  {st.label}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Data Principle Card with 3D Origami Geometric Heart (no testimonial is shown) */}
          <div className="lg:col-span-6 rounded-3xl bg-white/15 backdrop-blur-2xl border border-white/30 p-6 sm:p-7 flex items-center justify-between gap-6 shadow-[0_12px_32px_rgba(0,30,80,0.15)]">
            <div className="space-y-3 flex-1">
              <Quote className="w-7 h-7 text-sky-200 opacity-90" />
              <p className="text-xs sm:text-sm text-white font-medium leading-relaxed italic">
                &ldquo;Where SafarAI has no data, it says so. Charger availability, battery health and live
                telemetry are shown as unknown until a real source reports them.&rdquo;
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-white/20">
                <div>
                  <div className="text-xs font-bold text-white">SafarAI data principle</div>
                  <div className="text-[10px] text-sky-200 font-medium">How the product treats missing data</div>
                </div>
              </div>
            </div>

            {/* 3D Geometric Origami Heart Badge */}
            <div className="hidden sm:flex shrink-0 w-24 h-24 items-center justify-center drop-shadow-xl">
              <svg viewBox="0 0 100 100" className="w-full h-full">
                <defs>
                  <linearGradient id="heartFacet1" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#e0f2fe" />
                  </linearGradient>
                  <linearGradient id="heartFacet2" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#bae6fd" />
                    <stop offset="100%" stopColor="#7dd3fc" />
                  </linearGradient>
                  <linearGradient id="heartFacet3" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#0284c7" />
                  </linearGradient>
                </defs>

                {/* Low-poly geometric heart facets with gradient shading */}
                <polygon points="50,90 20,50 35,30 50,45" fill="url(#heartFacet1)" />
                <polygon points="50,90 50,45 65,30 80,50" fill="url(#heartFacet2)" />
                <polygon points="35,30 50,15 50,45" fill="#ffffff" />
                <polygon points="65,30 50,15 50,45" fill="url(#heartFacet2)" />
                <polygon points="20,50 10,35 35,30" fill="url(#heartFacet1)" />
                <polygon points="80,50 90,35 65,30" fill="url(#heartFacet3)" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
