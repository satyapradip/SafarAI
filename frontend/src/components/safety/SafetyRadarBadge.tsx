'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { CorridorSafetyReportDto } from '@safarai/types';
import {
  ShieldAlert,
  ShieldCheck,
  Moon,
  PhoneCall,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Video,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';

interface SafetyRadarBadgeProps {
  origin: { latitude: number; longitude: number; name?: string };
  destination: { latitude: number; longitude: number; name?: string };
}

export function SafetyRadarBadge({ origin, destination }: SafetyRadarBadgeProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'HAVENS' | 'SCAMS'>('HAVENS');

  const { data: report, isLoading } = useQuery<CorridorSafetyReportDto>({
    queryKey: [
      'corridorSafety',
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        originLat: origin.latitude.toString(),
        originLng: origin.longitude.toString(),
        destLat: destination.latitude.toString(),
        destLng: destination.longitude.toString(),
        maxDetourKm: '25',
      });
      const res = await apiClient<CorridorSafetyReportDto>(
        `/safety/corridor?${params.toString()}`
      );
      return res;
    },
    enabled: Boolean(origin.latitude && destination.latitude),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="h-28 rounded-3xl bg-slate-100 animate-pulse border border-slate-200" />
    );
  }

  if (!report) return null;

  const getSafetyBadgeProps = (level: string) => {
    switch (level) {
      case 'EXCELLENT':
        return {
          label: 'High Security Corridor',
          badgeBg: 'bg-emerald-500/10 text-emerald-800 border-emerald-300',
          indicatorColor: 'bg-emerald-500',
          scoreColor: 'text-emerald-700',
        };
      case 'SAFE':
        return {
          label: 'Safe Highway Corridor',
          badgeBg: 'bg-teal-500/10 text-teal-800 border-teal-300',
          indicatorColor: 'bg-teal-500',
          scoreColor: 'text-teal-700',
        };
      case 'MODERATE':
        return {
          label: 'Moderate Patrol Corridor',
          badgeBg: 'bg-amber-500/10 text-amber-800 border-amber-300',
          indicatorColor: 'bg-amber-500',
          scoreColor: 'text-amber-700',
        };
      default:
        return {
          label: 'Caution Advised',
          badgeBg: 'bg-rose-500/10 text-rose-800 border-rose-300',
          indicatorColor: 'bg-rose-500',
          scoreColor: 'text-rose-700',
        };
    }
  };

  const badgeProps = getSafetyBadgeProps(report.safetyLevel);

  return (
    <div className="antigravity-card rounded-3xl bg-white border border-slate-200/90 shadow-soft-float p-5 sm:p-7 space-y-5">
      {/* Top Banner: Score, Level & Night Travel Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-azure-600 flex items-center justify-center text-white shadow-md shadow-blue-500/25 shrink-0">
            <ShieldCheck className="w-6 h-6" />
            <span
              className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white ${badgeProps.indicatorColor}`}
            />
          </div>

          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-display">
                Women Safety & Scam Radar
              </h3>
              <span
                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${badgeProps.badgeBg}`}
              >
                {badgeProps.label}
              </span>
            </div>

            <p className="text-xs text-slate-600 font-medium mt-0.5">
              Empirical safety evaluation, 24/7 safe havens & verified fraud radar
            </p>
          </div>
        </div>

        {/* Safety Score Pill */}
        <div className="flex items-center space-x-3 self-start sm:self-center bg-slate-50 border border-slate-200/80 px-4 py-2 rounded-2xl">
          <div className="text-right">
            <div className="text-[10px] uppercase font-black text-slate-600 tracking-wider">
              Safety Score
            </div>
            <div className={`text-xl font-black ${badgeProps.scoreColor} leading-none font-display`}>
              {report.overallSafetyScore}
              <span className="text-xs font-bold text-slate-600">/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Night Travel Advisory & Solo Passenger Badge */}
      <div
        className={`p-3.5 rounded-2xl border flex items-start gap-3 text-xs leading-relaxed font-medium ${
          report.nightTravelSafe
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            : 'bg-amber-50/70 border-amber-200 text-amber-900'
        }`}
      >
        <Moon className={`w-4 h-4 shrink-0 mt-0.5 ${report.nightTravelSafe ? 'text-emerald-700' : 'text-amber-700'}`} />
        <div className="flex-1">
          <div className="font-bold flex items-center gap-1.5">
            <span>{report.nightTravelSafe ? 'Verified Safe for Solo & Night Travel' : 'Night Travel Caution'}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/60 font-black">
              Avg ETA: {report.factors.avgEmergencyResponseMinutes}m response
            </span>
          </div>
          <p className="text-[11px] mt-0.5 text-slate-700">{report.nightTravelAdvisory}</p>
        </div>
      </div>

      {/* 1-Tap Emergency Helplines Strip */}
      <div>
        <div className="text-[10px] font-black uppercase text-slate-600 tracking-wider mb-2 flex items-center gap-1">
          <PhoneCall className="w-3 h-3 text-rose-500" /> Instant 24/7 Emergency Dialers
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {report.emergencyHelplines.map((line) => (
            <a
              key={line.number}
              href={`tel:${line.number}`}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all active:scale-95 group min-h-[44px]"
            >
              <div className="truncate pr-1">
                <div className="text-[10px] font-bold text-slate-600 truncate">{line.name}</div>
                <div className="text-xs font-black text-slate-900 leading-tight flex items-center gap-1">
                  <span>{line.number}</span>
                </div>
              </div>
              <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 group-hover:bg-rose-600 group-hover:text-white transition-colors">
                <PhoneCall className="w-3 h-3" />
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Expand / Collapse Details Button */}
      <div className="pt-1 border-t border-slate-100">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full flex items-center justify-between text-xs font-bold text-slate-600 hover:text-slate-900 py-1 transition-colors"
        >
          <span className="flex items-center gap-2">
            <span>
              {report.safeHavens.length} Safe Havens &bull; {report.scamAlerts.length} Scam Alerts on Route
            </span>
          </span>
          <span className="flex items-center gap-1 text-azure-600">
            <span>{isExpanded ? 'Hide Details' : 'View Safety Details & Scam Alerts'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
      </div>

      {/* Expanded Safe Havens & Scam Alerts Section */}
      {isExpanded && (
        <div className="space-y-4 pt-2 animate-in fade-in duration-200">
          {/* Sub-tabs: Safe Havens vs Scam Alerts */}
          <div className="flex items-center space-x-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab('HAVENS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all min-h-[36px] ${
                activeTab === 'HAVENS'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              🛡️ Safe Havens ({report.safeHavens.length})
            </button>
            <button
              onClick={() => setActiveTab('SCAMS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all min-h-[36px] flex items-center gap-1.5 ${
                activeTab === 'SCAMS'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Scam Radar ({report.scamAlerts.length})</span>
            </button>
          </div>

          {/* Safe Havens Content */}
          {activeTab === 'HAVENS' && (
            <div className="space-y-3">
              {report.safeHavens.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {report.safeHavens.map((haven) => (
                    <div
                      key={haven.id}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{haven.name}</span>
                            {haven.hasCctv && (
                              <span title="CCTV Monitored" className="text-emerald-600">
                                <Video className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{haven.highway}</div>
                        </div>

                        {haven.isOpen24Hours && (
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                            24/7 Active
                          </span>
                        )}
                      </div>

                      {/* Feature Tags */}
                      <div className="flex flex-wrap gap-1">
                        {haven.features.slice(0, 3).map((feat, fIdx) => (
                          <span
                            key={fIdx}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-600 font-medium"
                          >
                            {feat}
                          </span>
                        ))}
                      </div>

                      {/* Action Links */}
                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs font-bold">
                        <a
                          href={`tel:${haven.phone}`}
                          className="inline-flex items-center gap-1 text-emerald-600 hover:text-emerald-700"
                        >
                          <PhoneCall className="w-3 h-3" />
                          <span>{haven.phone}</span>
                        </a>

                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${haven.location.latitude},${haven.location.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-azure-600 hover:text-azure-700"
                        >
                          <span>Directions</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-xs text-slate-500 rounded-xl bg-slate-50">
                  No verified safe havens recorded for this specific corridor segment.
                </div>
              )}
            </div>
          )}

          {/* Scam Radar Alerts Content */}
          {activeTab === 'SCAMS' && (
            <div className="space-y-3">
              {report.scamAlerts.length > 0 ? (
                report.scamAlerts.map((scam) => (
                  <div
                    key={scam.id}
                    className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1 rounded-lg bg-rose-100 text-rose-700 shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="text-xs font-black text-rose-900">{scam.title}</h5>
                          <span className="text-[10px] text-slate-500">{scam.locationDescription}</span>
                        </div>
                      </div>

                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-200 text-rose-800 shrink-0">
                        {scam.verifiedReportsCount} Verified Reports
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed font-medium">
                      <strong>The Tactic:</strong> {scam.tacticDescription}
                    </p>

                    {/* How to Avoid Box */}
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-emerald-950 font-bold block mb-0.5">How to Protect Yourself:</strong>
                        <span>{scam.howToAvoid}</span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-emerald-700 rounded-xl bg-emerald-50 border border-emerald-200">
                  ✅ Zero active highway fraud or scam alerts reported along this corridor. Drive safely!
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
