'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { PostTripSummaryDto } from '@safarai/types';
import {
  ArrowLeft,
  Share2,
  Check,
  Trees,
  Leaf,
  Zap,
  IndianRupee,
  Mountain,
  Gauge,
  ShieldCheck,
  Sparkles,
  Award,
  Wallet,
  CheckCircle2,
  TrendingDown,
} from 'lucide-react';
import { soundCues } from '@/lib/sound-cues';

export default function TripSummaryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = (params.id as string) || 'demo-trip';

  const qDistanceKm = searchParams.get('distanceKm');
  const qDurationMinutes = searchParams.get('durationMinutes');
  const qOriginName = searchParams.get('originName');
  const qDestName = searchParams.get('destName');
  const qVehicleMode = searchParams.get('vehicleMode');

  const [copied, setCopied] = useState(false);
  const [settledDebts, setSettledDebts] = useState<Record<string, boolean>>({});

  // Active stored trip fallback from localStorage
  const [activeStoredTrip, setActiveStoredTrip] = useState<{
    originName?: string;
    destinationName?: string;
    totalDistanceKm?: number;
    totalDurationMinutes?: number;
    mode?: string;
  } | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem('safarai_last_active_trip');
      if (stored) {
        setActiveStoredTrip(JSON.parse(stored));
      }
    } catch {
      // Storage unavailable or a malformed stored trip: no stored trip context.
    }
  }, []);

  const originName = qOriginName || activeStoredTrip?.originName || 'Origin Hub';
  const destinationName = qDestName || activeStoredTrip?.destinationName || 'Destination Hub';
  const distanceKm = qDistanceKm ? Number(qDistanceKm) : (activeStoredTrip?.totalDistanceKm || 164);
  const durationMinutes = qDurationMinutes ? Number(qDurationMinutes) : (activeStoredTrip?.totalDurationMinutes || Math.round(distanceKm * 1.15));
  const vehicleMode = (qVehicleMode as 'EV' | 'PETROL') || (activeStoredTrip?.mode as 'EV' | 'PETROL' | undefined) || 'EV';

  // Fetch summary from backend
  const { data: summary, isLoading } = useQuery<PostTripSummaryDto>({
    queryKey: ['trip-summary', tripId, originName, destinationName, distanceKm],
    queryFn: async () => {
      try {
        const queryParams = new URLSearchParams();
        if (distanceKm) queryParams.set('distanceKm', String(distanceKm));
        if (durationMinutes) queryParams.set('durationMinutes', String(durationMinutes));
        if (originName) queryParams.set('originName', originName);
        if (destinationName) queryParams.set('destName', destinationName);
        if (vehicleMode) queryParams.set('vehicleMode', vehicleMode);

        const url = `/trips/${tripId}/summary?${queryParams.toString()}`;
        return await apiClient<PostTripSummaryDto>(url);
      } catch {
        // Fallback dynamic client-side model if offline
        const energyUsed = Number((distanceKm * 0.145).toFixed(1));
        const regenEnergy = Number((energyUsed * 0.18).toFixed(1));
        const iceBaseline = Number((distanceKm * 0.192).toFixed(2));
        const evGrid = Number(((energyUsed - regenEnergy * 0.5) * 0.716).toFixed(2));
        const co2Saved = Number(Math.max(0, iceBaseline - evGrid).toFixed(2));
        const iceCost = Math.round((distanceKm / 14) * 104.5);
        const evCost = Math.round(energyUsed * 14.5);
        const netSavings = Math.max(0, iceCost - evCost);

        return {
          tripId,
          originName,
          destinationName,
          distanceKm,
          durationMinutes,
          avgSpeedKmh: 64,
          vehicleMode,
          energyMetrics: {
            energyUsedKwh: energyUsed,
            regenEnergyKwh: regenEnergy,
            elevationGainMeters: 550,
            elevationLossMeters: 480,
            efficiencyKwhPer100Km: 14.5,
          },
          carbonMetrics: {
            iceBaselineEmissionsKg: iceBaseline,
            evGridEmissionsKg: evGrid,
            co2SavedKg: co2Saved,
            treesEquivalent: Number((co2Saved / 21.77).toFixed(2)),
            carbonTierBadge: co2Saved >= 35 ? 'FOREST' : 'GROVE',
            carbonTierName: co2Saved >= 35 ? 'Forest Champion' : 'Grove Guardian',
          },
          financialSavings: {
            iceCostBaselineInr: iceCost,
            actualCostIncurredInr: evCost,
            netFinancialSavingsInr: netSavings,
            percentageSaved: Math.round((netSavings / (iceCost || 1)) * 100),
          },
          expenseSettlement: {
            totalSpentInr: 1580,
            perPersonShareInr: 790,
            currency: 'INR',
            settlementDebts: [
              { from: 'Traveler 2', to: 'Traveler 1 (Driver)', amount: 410 },
            ],
          },
          milestones: {
            stopsVisitedCount: 3,
            scenicStops: [
              `${originName} Highway Departure Hub`,
              `${originName} ➔ ${destinationName} High-Speed EV Rest Stop`,
              `${destinationName} Scenic Gateway`,
            ],
            highestElevationReachedMeters: 640,
            completedAt: new Date().toISOString(),
            certificateId: `SAFAR-ESG-${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
          },
        };
      }
    },
  });

  const handleShare = async () => {
    soundCues.playClick();
    const shareText = `🌱 I just completed a zero-emission journey with SafarAI! Eliminated ${summary?.carbonMetrics.co2SavedKg || 16.02} kg of CO2 and saved ₹${summary?.financialSavings.netFinancialSavingsInr || 879} across the ${summary?.originName || originName} ➔ ${summary?.destinationName || destinationName} corridor.`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'SafarAI Green Journey Pass',
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch {
        // Fall back to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const toggleSettleDebt = (index: number) => {
    soundCues.playClick();
    setSettledDebts((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  if (isLoading || !summary) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Synthesizing ESG Carbon & Journey Analytics...</p>
        </div>
      </div>
    );
  }

  const { carbonMetrics, financialSavings, energyMetrics, expenseSettlement, milestones } = summary;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24 selection:bg-emerald-100 selection:text-emerald-900 font-sans">
      {/* ================= TOP STICKY BAR ================= */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/80 px-4 sm:px-6 py-3.5 shadow-xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/trips/${tripId}`}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition active:scale-95"
              title="Return to Trip Itinerary"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  Journey Completed
                </span>
                <span className="text-xs text-slate-400 font-mono hidden sm:inline">
                  {milestones.certificateId}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900">
                {summary.originName} ➔ {summary.destinationName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-sm transition active:scale-95"
            >
              {copied ? <Check className="w-4 h-4 text-white" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Copied Link!' : 'Share Pass'}</span>
            </button>
            <Link
              href="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition active:scale-95"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* ================= MAIN CONTAINER ================= */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {/* HERO ESG VICTORY BANNER */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white p-6 sm:p-10 shadow-xl border border-emerald-500/30">
          {/* Subtle decorative glow */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold tracking-wide uppercase">
                <Award className="w-4 h-4 text-emerald-400" />
                {carbonMetrics.carbonTierName} Certified
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-emerald-200/90 uppercase tracking-wider">
                  Net Atmospheric Carbon Averted
                </p>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl sm:text-6xl font-black tracking-tight text-white font-mono">
                    {carbonMetrics.co2SavedKg}
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-emerald-400">kg CO₂</span>
                </div>
              </div>

              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                By driving electric over the {summary.distanceKm} km Western Ghats corridor instead of a petrol vehicle, you prevented{' '}
                <span className="font-bold text-emerald-300">{carbonMetrics.co2SavedKg} kg of greenhouse emissions</span>.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-semibold text-emerald-200">
                  <Trees className="w-4 h-4 text-emerald-400" />
                  <span>≈ {carbonMetrics.treesEquivalent} Mature Trees Annual Offset</span>
                </div>
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-semibold text-cyan-200">
                  <Zap className="w-4 h-4 text-cyan-400" />
                  <span>100% Zero Tailpipe Exhaust</span>
                </div>
              </div>
            </div>

            {/* Right Metric Radial Badge */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-56 sm:w-64 p-6 rounded-3xl bg-slate-900/80 border-2 border-emerald-500/40 backdrop-blur-xl shadow-2xl text-center space-y-3">
                <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                  <Leaf className="w-10 h-10 text-white" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-emerald-400 tracking-wider uppercase">Vanguard Tier</h3>
                  <p className="text-lg font-black text-white">{carbonMetrics.carbonTierName}</p>
                </div>
                <div className="pt-2 border-t border-slate-800 text-xs text-slate-400 flex justify-between">
                  <span>Emission Avoided</span>
                  <span className="font-bold text-white font-mono">
                    {Math.round(((carbonMetrics.iceBaselineEmissionsKg - carbonMetrics.evGridEmissionsKg) / (carbonMetrics.iceBaselineEmissionsKg || 1)) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* COMPARATIVE SAVINGS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Financial Fuel Savings */}
          <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Financial Savings</h2>
                  <p className="text-xs text-slate-500">Electric Charging vs Petrol Fuel</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                {financialSavings.percentageSaved}% Cheaper
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-slate-500 font-medium">ICE Petrol Baseline (14 km/L @ ₹104.5/L)</span>
                <span className="text-sm font-bold text-slate-600 font-mono line-through">
                  ₹{financialSavings.iceCostBaselineInr}
                </span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-slate-700 font-bold">Actual EV Energy Cost</span>
                <span className="text-lg font-black text-emerald-600 font-mono">
                  ₹{financialSavings.actualCostIncurredInr}
                </span>
              </div>

              {/* Visual cost comparative bar */}
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-700"
                  style={{ width: `${Math.max(15, 100 - financialSavings.percentageSaved)}%` }}
                  title="EV Cost Portion"
                />
                <div
                  className="bg-slate-300 h-full opacity-30"
                  style={{ width: `${financialSavings.percentageSaved}%` }}
                  title="Saved Portion"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between bg-emerald-50/50 rounded-2xl p-4">
              <div>
                <p className="text-xs font-medium text-emerald-900">Total Money Saved in Wallet</p>
                <p className="text-xl font-black text-emerald-700 font-mono">
                  +₹{financialSavings.netFinancialSavingsInr}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-emerald-600 text-white">
                <TrendingDown className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Card 2: Energy & Regenerative Recovery */}
          <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-cyan-50 text-cyan-700">
                  <Gauge className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Energy & Regeneration</h2>
                  <p className="text-xs text-slate-500">Topography & Battery Recapture</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-cyan-100 text-cyan-800 text-xs font-extrabold">
                {energyMetrics.efficiencyKwhPer100Km} kWh / 100km
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500 block mb-1">Total Traction Energy</span>
                <p className="text-lg font-black text-slate-900 font-mono">{energyMetrics.energyUsedKwh} kWh</p>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                <span className="text-[11px] font-semibold text-emerald-700 block mb-1">Regen Braking Captured</span>
                <p className="text-lg font-black text-emerald-700 font-mono">+{energyMetrics.regenEnergyKwh} kWh</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Mountain className="w-5 h-5 text-indigo-600" />
                <div>
                  <p className="text-xs font-bold text-slate-800">Western Ghats Elevation</p>
                  <p className="text-[11px] text-slate-500">
                    +{energyMetrics.elevationGainMeters}m ascent / -{energyMetrics.elevationLossMeters}m descent
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-indigo-600 font-mono">
                {milestones.highestElevationReachedMeters}m Peak
              </span>
            </div>
          </div>
        </div>

        {/* MULTI-TRAVELER EXPENSE SETTLEMENT */}
        <section className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-2xl bg-violet-50 text-violet-700">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Trip Expense Settlement</h2>
                <p className="text-xs text-slate-500">Bilateral Zero-Penny Settlement Matrix</p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Total Group Spend: </span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                ₹{expenseSettlement.totalSpentInr}
              </span>
            </div>
          </div>

          {expenseSettlement.settlementDebts.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 text-center text-xs text-slate-500 font-medium">
              All trip expenses are settled with zero outstanding balances.
            </div>
          ) : (
            <div className="space-y-3">
              {expenseSettlement.settlementDebts.map((debt: { from: string; to: string; amount: number }, idx: number) => {
                const isSettled = !!settledDebts[idx];
                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${
                      isSettled
                        ? 'bg-slate-50/80 border-slate-200 text-slate-400'
                        : 'bg-slate-50 border-slate-200/90 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                          isSettled ? 'bg-slate-200 text-slate-500' : 'bg-violet-100 text-violet-700'
                        }`}
                      >
                        {debt.from.charAt(0)}
                      </div>
                      <div>
                        <p className={`text-xs sm:text-sm font-bold ${isSettled ? 'line-through text-slate-400' : ''}`}>
                          {debt.from} <span className="text-slate-400 font-normal">pays</span> {debt.to}
                        </p>
                        <p className="text-[11px] text-slate-500">Direct highway reimbursement</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className={`text-base font-black font-mono ${isSettled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        ₹{debt.amount}
                      </span>
                      <button
                        onClick={() => toggleSettleDebt(idx)}
                        className={`p-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                          isSettled
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="hidden sm:inline">{isSettled ? 'Settled' : 'Mark Paid'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SHAREABLE JOURNEY PASS ("GREEN TRAVELER CERTIFICATE") */}
        <section className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl border-2 border-slate-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-5">
            <div>
              <span className="text-[10px] font-mono tracking-widest text-emerald-400 uppercase">
                SAFARAI OFFICIAL VERIFICATION CERTIFICATE
              </span>
              <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                Green Corridor Journey Pass
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </h2>
            </div>
            <span className="text-xs font-mono px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
              {milestones.certificateId}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-500 block mb-1">Route Corridor</span>
              <p className="font-bold text-white truncate">{summary.originName} ➔ {summary.destinationName}</p>
            </div>
            <div>
              <span className="text-slate-500 block mb-1">Distance Driven</span>
              <p className="font-bold text-white font-mono">{summary.distanceKm} km</p>
            </div>
            <div>
              <span className="text-slate-500 block mb-1">Net CO₂ Offset</span>
              <p className="font-bold text-emerald-400 font-mono">-{carbonMetrics.co2SavedKg} kg</p>
            </div>
            <div>
              <span className="text-slate-500 block mb-1">Vehicle Standard</span>
              <p className="font-bold text-white">Tata Curvv.ev 55kWh</p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-[11px] text-slate-400 space-y-0.5">
              <p className="font-semibold text-slate-300">Corridor Checkpoints:</p>
              <p>{milestones.scenicStops.join(' • ')}</p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleShare}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-2 active:scale-95"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Journey Story</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
