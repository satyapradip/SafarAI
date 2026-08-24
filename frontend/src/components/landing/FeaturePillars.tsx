'use client';

import React from 'react';
import { Gauge, ShieldCheck, Headphones, Leaf } from 'lucide-react';

export function FeaturePillars() {
  const features = [
    {
      title: 'Deterministic Range Physics',
      badge: 'Formula-Driven',
      desc: 'Models kinetic drag Faero, terrain elevation gain/loss, and AC climate load.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(10,132,255,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-azure-500 via-sky-500 to-blue-600 flex items-center justify-center text-white shadow-inner">
            <Gauge className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: 'Guaranteed Slot Locks',
      badge: 'Zero-Queue Lock',
      desc: '30-minute charging bay reservations with PostgreSQL atomic transactional isolation.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(0,102,204,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-azure-600 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-inner">
            <ShieldCheck className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: '24/7 Roadside SOS Recovery',
      badge: '< 3 Min SLA',
      desc: 'Instant GPS lock triage with mobile DC fast-charging recovery unit dispatch.',
      icon: (
        <div className="relative w-14 h-14 flex items-center justify-center rounded-2xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_-4px_rgba(14,165,233,0.25)] shrink-0">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-500 flex items-center justify-center text-white shadow-inner">
            <Headphones className="w-7 h-7 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      title: 'ESG & Carbon Offset Engine',
      badge: 'Certified Audit',
      desc: 'Quantified CO2 avoided vs petrol/diesel with exportable compliance certificates.',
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
            className="group relative rounded-3xl bg-white p-6 shadow-[0_10px_30px_-8px_rgba(0,50,120,0.08)] border border-slate-100 hover:border-azure-500/30 hover:translate-y-[-4px] hover:shadow-[0_20px_40px_-10px_rgba(0,102,204,0.15)] transition-all duration-300 flex flex-col justify-between"
          >
            {/* Top Row: 3D Embossed Icon + Badge */}
            <div className="flex items-start justify-between gap-3">
              {feat.icon}
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold tracking-wide uppercase group-hover:bg-azure-50 group-hover:text-azure-600 transition-colors">
                {feat.badge}
              </span>
            </div>

            {/* Title & Description */}
            <div className="mt-5">
              <h4 className="text-base font-extrabold text-slate-900 leading-snug group-hover:text-azure-600 transition-colors">
                {feat.title}
              </h4>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                {feat.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
