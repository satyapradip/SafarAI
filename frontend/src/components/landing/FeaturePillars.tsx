'use client';

import React from 'react';
import { Gauge, ShieldCheck, Headphones, Leaf } from 'lucide-react';

export function FeaturePillars() {
  const features = [
    {
      title: 'Deterministic Energy Estimates',
      badge: 'Formula-Driven',
      desc: 'Distance, energy and charging checks are calculated by code from the route and your vehicle details, not by AI.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(10,132,255,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-azure-500 via-sky-500 to-blue-600 flex items-center justify-center text-white shadow-inner">
            <Gauge className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: 'Charging Station Lookup',
      badge: 'Source-Labelled',
      desc: 'Stations known to SafarAI. Availability is shown only when a source reports it.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(0,102,204,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-azure-600 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-inner">
            <ShieldCheck className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: 'Emergency Numbers',
      badge: 'Helplines',
      desc: 'National emergency numbers one tap away. SafarAI does not dispatch help.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(14,165,233,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-500 flex items-center justify-center text-white shadow-inner">
            <Headphones className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: 'Battery Health Records',
      badge: 'From Your Logs',
      desc: 'Battery health estimated from the logs recorded for your vehicle; unknown without them.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(16,185,129,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 flex items-center justify-center text-white shadow-inner">
            <Leaf className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
  ];

  return (
    <section className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {features.map((feat, idx) => (
          <div
            key={idx}
            className="antigravity-card group relative rounded-3xl bg-white p-6 shadow-soft-float border border-slate-200/90 hover:border-azure-500/50 flex flex-col justify-between"
          >
            {/* Top Row: 3D Embossed Icon + Badge */}
            <div className="flex items-start justify-between gap-3">
              {feat.icon}
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black tracking-wide uppercase group-hover:bg-azure-50 group-hover:text-azure-600 transition-colors border border-slate-200/60">
                {feat.badge}
              </span>
            </div>

            {/* Title & Description with High Contrast */}
            <div className="mt-5">
              <h4 className="text-base font-black text-slate-900 leading-snug group-hover:text-azure-600 transition-colors font-display">
                {feat.title}
              </h4>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed font-medium">
                {feat.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
