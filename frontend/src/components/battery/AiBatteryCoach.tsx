'use client';

import { Sparkles, CheckCircle2, ShieldCheck, Lightbulb } from 'lucide-react';

interface AiBatteryCoachProps {
  tips: string[];
  sohPercent: number;
}

export function AiBatteryCoach({ tips, sohPercent }: AiBatteryCoachProps) {
  const longevityScore = (sohPercent / 10).toFixed(1);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-azure-600 via-blue-600 to-sky-600 p-6 sm:p-8 shadow-[0_20px_45px_-10px_rgba(0,50,150,0.30)] text-white relative overflow-hidden space-y-6">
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
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-extrabold uppercase tracking-wider mb-2 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span>AI Battery Preservation Engine</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white font-display">
            Personalized Battery Life Coaching
          </h3>
          <p className="text-xs text-sky-100 mt-1">
            Algorithmic recommendations to extend pack longevity by up to <strong>+2.4 years</strong>.
          </p>
        </div>

        <div className="px-4 py-2 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 text-left shrink-0">
          <span className="text-[10px] uppercase font-bold text-sky-200 block">Longevity Score</span>
          <span className="text-xl font-extrabold text-white">{longevityScore} / 10</span>
        </div>
      </div>

      {/* Recommendations Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
        {tips.map((tip, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-white/15 backdrop-blur-xl border border-white/25 flex items-start space-x-3"
          >
            <div className="w-7 h-7 rounded-xl bg-white/25 flex items-center justify-center shrink-0 mt-0.5">
              <Lightbulb className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <div className="text-xs font-bold text-white leading-snug">{tip}</div>
              <div className="text-[10px] text-sky-200 mt-1 font-semibold flex items-center space-x-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                <span>Potential SOH Preservation: +0.4%/yr</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Target Daily Limit Quick Switch */}
      <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs relative z-10">
        <div className="flex items-center space-x-2 text-sky-100">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>
            Recommended in-car target charge limit: <strong>80% for Daily Driving</strong> (100% only before highway tours).
          </span>
        </div>

        <span className="px-3 py-1 rounded-xl bg-white text-azure-700 font-extrabold text-xs shrink-0 text-center shadow-sm">
          Active Limit: 80%
        </span>
      </div>
    </div>
  );
}
