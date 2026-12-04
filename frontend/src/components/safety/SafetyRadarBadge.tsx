'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { CorridorSafetyReportDto } from '@safarai/types';
import { ShieldAlert, PhoneCall, ChevronDown, ChevronUp, AlertTriangle, ExternalLink, Info } from 'lucide-react';
import {
  DEMO_DATA_LABEL,
  DEMO_SAFETY_NOTE,
  SAFETY_SOURCE_UNAVAILABLE,
  SOURCE_LOAD_FAILED,
  isSourceUnavailable,
} from '@/lib/corridor-sources';

interface SafetyRadarBadgeProps {
  origin: { latitude: number; longitude: number; name?: string };
  destination: { latitude: number; longitude: number; name?: string };
}

/**
 * Corridor safety records (R1-G4, D1). No verified safety source exists, so this card never shows a safety
 * score, level, night-travel verdict, response time, place contact number, opening hours or verification
 * count. Production: the source is unavailable (stated as such, never as "safe"). Demo mode: SafarAI demo
 * seed records, labelled. The national emergency numbers are always reachable through the SOS page.
 */
export function SafetyRadarBadge({ origin, destination }: SafetyRadarBadgeProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'HAVENS' | 'SCAMS'>('SCAMS');

  const { data: report, isLoading, error } = useQuery<CorridorSafetyReportDto>({
    queryKey: ['corridorSafety', origin.latitude, origin.longitude, destination.latitude, destination.longitude],
    queryFn: async () => {
      const params = new URLSearchParams({
        originLat: origin.latitude.toString(),
        originLng: origin.longitude.toString(),
        destLat: destination.latitude.toString(),
        destLng: destination.longitude.toString(),
        maxDetourKm: '25',
      });
      return apiClient<CorridorSafetyReportDto>(`/safety/corridor?${params.toString()}`);
    },
    enabled: Boolean(origin.latitude && destination.latitude),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (isLoading) {
    return <div className="h-28 rounded-3xl bg-slate-100 animate-pulse border border-slate-200" />;
  }

  const emergencyStrip = (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <a
        href="tel:112"
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 font-black text-rose-800 min-h-[40px]"
      >
        <PhoneCall className="w-3.5 h-3.5" />
        <span>National Emergency Number 112</span>
      </a>
      <Link href="/sos" className="font-bold text-azure-600 hover:text-azure-700 underline">
        All national helplines
      </Link>
    </div>
  );

  if (error || !report) {
    const unavailable = isSourceUnavailable(error, 'SAFETY_SOURCE_UNAVAILABLE');
    return (
      <div className="rounded-3xl bg-surface border border-slate-200/90 p-5 sm:p-7 space-y-3" data-testid="safety-source-unavailable">
        <div className="flex items-center gap-2">
          <Info className="w-5 h-5 text-slate-500 shrink-0" />
          <h3 className="text-base font-black text-slate-900 font-display">Route safety information</h3>
        </div>
        <p className="text-xs text-slate-600 font-medium">{unavailable ? SAFETY_SOURCE_UNAVAILABLE : SOURCE_LOAD_FAILED}</p>
        {emergencyStrip}
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float p-5 sm:p-7 space-y-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base sm:text-lg font-black text-slate-900 font-display">Scam advisories &amp; stop records</h3>
          <span
            className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-300"
            data-testid="safety-demo-label"
          >
            {DEMO_DATA_LABEL}
          </span>
        </div>
        <p className="text-xs text-slate-600 font-medium">{DEMO_SAFETY_NOTE}</p>
      </div>

      {/* National emergency numbers: authoritative, not seed data. */}
      <div>
        <div className="text-[10px] font-black uppercase text-slate-600 tracking-wider mb-2 flex items-center gap-1">
          <PhoneCall className="w-3 h-3 text-rose-500" /> National emergency numbers
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {report.emergencyHelplines.map((line) => (
            <a
              key={line.number}
              href={`tel:${line.number}`}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 min-h-[44px]"
            >
              <div className="truncate pr-1">
                <div className="text-[10px] font-bold text-slate-600 truncate">{line.name}</div>
                <div className="text-xs font-black text-slate-900 leading-tight">{line.number}</div>
              </div>
              <PhoneCall className="w-3 h-3 text-rose-600 shrink-0" />
            </a>
          ))}
        </div>
      </div>

      <div className="pt-1 border-t border-slate-100">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-600 hover:text-slate-900 py-1"
        >
          <span>
            {report.scamAlerts.length} demo advisories &bull; {report.safeHavens.length} demo stop records
          </span>
          <span className="flex items-center gap-1 text-azure-600">
            <span>{isExpanded ? 'Hide' : 'Show demo records'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center space-x-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab('SCAMS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold min-h-[36px] flex items-center gap-1.5 ${
                activeTab === 'SCAMS' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Advisories ({report.scamAlerts.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('HAVENS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold min-h-[36px] ${
                activeTab === 'HAVENS' ? 'bg-obsidian text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Stop records ({report.safeHavens.length})
            </button>
          </div>

          {activeTab === 'SCAMS' &&
            (report.scamAlerts.length > 0 ? (
              <div className="space-y-3">
                {report.scamAlerts.map((scam) => (
                  <div key={scam.id} className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <div>
                        <h5 className="text-xs font-black text-rose-900">{scam.title}</h5>
                        <span className="text-[10px] text-slate-500">{scam.locationDescription} · demo record</span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>Reported tactic:</strong> {scam.tacticDescription}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>How to protect yourself:</strong> {scam.howToAvoid}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-4 text-center text-xs text-slate-500 rounded-xl bg-slate-50">
                No demo advisory record for this route. This does not mean the route is safe.
              </p>
            ))}

          {activeTab === 'HAVENS' &&
            (report.safeHavens.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.safeHavens.map((haven) => (
                  <div key={haven.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-xs font-bold text-slate-900">{haven.name}</div>
                    <div className="text-[10px] text-slate-500">{haven.highway} · demo record, opening hours and facilities unknown</div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${haven.location.latitude},${haven.location.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-azure-600 hover:text-azure-700"
                    >
                      <span>Open in maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-4 text-center text-xs text-slate-500 rounded-xl bg-slate-50">
                No demo stop record for this route.
              </p>
            ))}
        </div>
      )}
    </div>
  );
}
