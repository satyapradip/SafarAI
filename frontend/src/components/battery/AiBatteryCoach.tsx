'use client';

import React from 'react';
import { Sparkles, CheckCircle2, ShieldCheck, Lightbulb } from 'lucide-react';

export interface ActionableTipItem {
  id?: string;
  title?: string;
  description?: string;
  priority?: string;
  category?: string;
}

interface AiBatteryCoachProps {
  tips: Array<string | ActionableTipItem>;
  sohPercent: number;
}

export function AiBatteryCoach({ tips = [], sohPercent = 96.4 }: AiBatteryCoachProps) {
  const longevityScore = (sohPercent / 10).toFixed(1);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-azure-600 via-blue-600 to-sky-600 p-6 sm:p-8 shadow-2xl text-white relative overflow-hidden space-y-6">
      {/* Background 3D Origami Watermark */}
      <div className="absolute -right-8 -bottom-8 w-64 h-64 opacity-15 pointer-events-none">
        <svg viewBox="0 0 200 200" className="w-full h-full">
          <polygon points="20,80 180,20 100,120" fill="#ffffff" />
          <polygon points="100,120 180,20 120,180" fill="#cbd5e1" />
        </svg>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-black uppercase tracking-wider mb-2 backdrop-blur-md border border-white/30 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span>AI Battery Preservation Engine</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white font-display">
            Personalized Battery Life Coaching
          </h3>
          <p className="text-xs text-sky-100 font-medium mt-1">
            Algorithmic recommendations to extend pack longevity by up to <strong>+2.4 years</strong>.
          </p>
        </div>

        <div className="px-4 py-2.5 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 text-left shrink-0 shadow-inner">
          <span className="text-[10px] uppercase font-black text-sky-200 block">Longevity Score</span>
          <span className="text-xl font-black text-white font-display">{longevityScore} / 10</span>
        </div>
      </div>

      {/* Recommendations Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
        {tips.map((tip, idx) => {
          const title =
            typeof tip === 'string'
              ? tip
              : tip.title || tip.description || 'Battery Preservation Habit';
          const description = typeof tip === 'string' ? null : tip.description;

          return (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-white/15 backdrop-blur-xl border border-white/25 flex items-start space-x-3.5 shadow-sm"
            >
              <div className="w-8 h-8 rounded-xl bg-white/25 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Lightbulb className="w-4 h-4 text-amber-300" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-black text-white leading-snug">{title}</div>
                {description && description !== title && (
                  <p className="text-[11px] text-sky-100/90 mt-1 font-medium leading-relaxed">
                    {description}
                  </p>
                )}
                <div className="text-[10px] text-sky-200 mt-2 font-bold flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Potential SOH Preservation: +0.4%/yr</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Target Daily Limit Quick Switch */}
      <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs relative z-10">
        <div className="flex items-center space-x-2 text-sky-100 font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>
            Recommended in-car target charge limit: <strong className="text-white font-black">80% for Daily Driving</strong> (100% only before highway tours).
          </span>
        </div>

        <span className="px-3.5 py-1.5 rounded-xl bg-surface text-azure-700 font-black text-xs shrink-0 text-center shadow-md">
          Active Limit: 80%
        </span>
      </div>
    </div>
  );
}
