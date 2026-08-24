'use client';

import React from 'react';
import { MapPin, Cpu, CalendarCheck, ShieldCheck } from 'lucide-react';

export function HowItWorksFlow() {
  const steps = [
    {
      num: '01',
      title: 'Enter Route & Battery SOC',
      desc: 'Input your origin, destination, vehicle model, and starting battery percentage.',
      icon: (
        <div className="relative w-16 h-16 flex items-center justify-center rounded-3xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_10px_25px_-5px_rgba(10,132,255,0.28)]">
          <div className="w-full h-full rounded-[22px] bg-gradient-to-br from-sky-400 to-azure-600 flex items-center justify-center text-white shadow-inner">
            <MapPin className="w-8 h-8 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      num: '02',
      title: 'AI Physics Range Engine',
      desc: 'RangePredictor computes terrain elevation, kinetic drag, and HVAC climate drain.',
      icon: (
        <div className="relative w-16 h-16 flex items-center justify-center rounded-3xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_10px_25px_-5px_rgba(0,102,204,0.28)]">
          <div className="w-full h-full rounded-[22px] bg-gradient-to-br from-azure-500 to-blue-600 flex items-center justify-center text-white shadow-inner">
            <Cpu className="w-8 h-8 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      num: '03',
      title: 'Lock Guaranteed Slot',
      desc: 'Reserve a 30-minute charging slot with atomic transactional zero-queue assurance.',
      icon: (
        <div className="relative w-16 h-16 flex items-center justify-center rounded-3xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_10px_25px_-5px_rgba(14,165,233,0.28)]">
          <div className="w-full h-full rounded-[22px] bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center text-white shadow-inner">
            <CalendarCheck className="w-8 h-8 drop-shadow-md" />
          </div>
        </div>
      ),
    },
    {
      num: '04',
      title: 'Zero Range Anxiety',
      desc: 'Drive with total confidence backed by real-time telemetry and 24/7 SOS recovery.',
      icon: (
        <div className="relative w-16 h-16 flex items-center justify-center rounded-3xl p-0.5 bg-gradient-to-b from-white to-slate-200 shadow-[0_10px_25px_-5px_rgba(16,185,129,0.28)]">
          <div className="w-full h-full rounded-[22px] bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-inner">
            <ShieldCheck className="w-8 h-8 drop-shadow-md" />
          </div>
        </div>
      ),
    },
  ];

  return (
    <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-8">
      {/* Section Header */}
      <div className="text-center mb-16">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-azure-600 mb-1">
          Algorithmic Workflow
        </div>
        <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-slate-900 uppercase font-display">
          How SafarAI Works
        </h2>
        <div className="w-16 h-1 bg-azure-600 rounded-full mx-auto mt-2.5" />
        <p className="text-xs sm:text-sm text-slate-500 mt-2.5 max-w-md mx-auto font-medium">
          Four mathematical steps to eliminate range anxiety and guarantee seamless charging.
        </p>
      </div>

      {/* 4-Step Pipeline with SVG Connectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 relative">
        {steps.map((step, idx) => (
          <div key={idx} className="relative flex flex-col items-center text-center group">
            {/* Step Icon Container with 3D shadow */}
            <div className="mb-5 transform group-hover:scale-105 transition-transform duration-300">
              {step.icon}
            </div>

            {/* Step Number Tag */}
            <div className="px-3 py-0.5 rounded-full bg-slate-100 text-azure-600 text-[10px] font-extrabold tracking-wider uppercase mb-2">
              Step {step.num}
            </div>

            {/* Step Title */}
            <h3 className="text-base font-extrabold text-slate-900 leading-snug group-hover:text-azure-600 transition-colors">
              {step.title}
            </h3>

            {/* Description */}
            <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-[220px] font-medium">
              {step.desc}
            </p>

            {/* Clean SVG Connecting Arrow (Desktop only, for steps 1-3) */}
            {idx < 3 && (
              <div className="hidden lg:block absolute top-8 -right-6 w-12 h-6 pointer-events-none z-0">
                <svg viewBox="0 0 50 20" className="w-full h-full text-azure-300">
                  <line
                    x1="5"
                    y1="10"
                    x2="40"
                    y2="10"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  <polygon points="38,6 46,10 38,14" fill="currentColor" />
                </svg>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
