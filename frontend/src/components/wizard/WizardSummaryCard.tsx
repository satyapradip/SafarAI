'use client';

import React from 'react';
import {
  Zap,
  Compass,
  MapPin,
  Calendar,
  Users,
  IndianRupee,
  Utensils,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { TripIntentRequest, Waypoint } from '@safarai/types';
import { DRIVE_TIME_UNKNOWN, ROUGH_DISTANCE_EXPLANATION, ROUGH_DISTANCE_LABEL } from '@/lib/trip-estimates';

/** The intent as entered so far: a place is null until it is chosen from search results. */
export type WizardIntentPreview = Omit<TripIntentRequest, 'origin' | 'destination'> & {
  origin: Waypoint | null;
  destination: Waypoint | null;
};

interface WizardSummaryCardProps {
  intent: WizardIntentPreview;
  /** Rough straight-line × 1.25 distance; null when it cannot be estimated. Never a route distance. */
  distanceKmEstimated: number | null;
  isSubmitting: boolean;
  onGenerateTrip: () => void;
  canSubmit: boolean;
}

export const WizardSummaryCard: React.FC<WizardSummaryCardProps> = ({
  intent,
  distanceKmEstimated,
  isSubmitting,
  onGenerateTrip,
  canSubmit,
}) => {
  const isEv = intent.mode === 'EV';

  return (
    <div className="w-full bg-white/95 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg flex flex-col justify-between space-y-5">
      <div>
        {/* Header Badge */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 mb-4">
          <div className="flex items-center gap-2">
            <span
              className={`w-7 h-7 rounded-xl flex items-center justify-center text-white ${
                isEv ? 'bg-azure-600' : 'bg-amber-500 text-slate-950'
              }`}
            >
              {isEv ? <Zap className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-900">
              Trip Overview
            </span>
          </div>
          <span
            className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
              isEv ? 'bg-azure-100 text-azure-800' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {isEv ? 'Electric Odyssey' : 'Scenic Explorer'}
          </span>
        </div>

        {/* Route Snapshot */}
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase text-slate-400">Route</div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                {intent.origin?.name ?? 'Starting point not selected'} →{' '}
                {intent.destination?.name ?? 'Destination not selected'}
              </div>
              <div className="text-[11px] font-bold text-slate-500" data-testid="wizard-summary-distance">
                {distanceKmEstimated !== null
                  ? `${ROUGH_DISTANCE_LABEL}: ≈ ${distanceKmEstimated} km (${ROUGH_DISTANCE_EXPLANATION}) • ${DRIVE_TIME_UNKNOWN}`
                  : DRIVE_TIME_UNKNOWN}
              </div>
            </div>
          </div>

          {/* Dates & Party */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-start gap-2">
              <Calendar className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-black uppercase text-slate-400">Duration</div>
                <div className="text-xs font-black text-slate-900">
                  {intent.durationDays} {intent.durationDays === 1 ? 'Day' : 'Days'}
                </div>
                <div className="text-[10px] font-semibold text-slate-500">{intent.startDate}</div>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Users className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-black uppercase text-slate-400">Party</div>
                <div className="text-xs font-black text-slate-900">
                  {intent.travelerCount} Travelers
                </div>
                <div className="text-[10px] font-semibold text-slate-500 capitalize">
                  {intent.groupType.toLowerCase()}
                </div>
              </div>
            </div>
          </div>

          {/* Budget & Food */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-start gap-2">
              <IndianRupee className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-black uppercase text-slate-400">Budget Tier</div>
                <div className="text-xs font-black text-slate-900 capitalize">
                  {intent.budgetTier.toLowerCase()}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Utensils className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-black uppercase text-slate-400">Dining Style</div>
                <div className="text-xs font-black text-slate-900 truncate">
                  {intent.dietaryPreferences[0]?.replace('_', ' ') || 'Local Flavors'}
                </div>
              </div>
            </div>
          </div>

          {/* Mode Vehicle Spec Snapshot */}
          <div className="pt-2 border-t border-slate-100">
            {isEv ? (
              <div className="p-3 bg-azure-50/80 border border-azure-200 rounded-2xl">
                <div className="text-[10px] font-black uppercase text-azure-800 tracking-wider">
                  EV Physics Parameters
                </div>
                {/* R1-G5 (D5): only the traveler's chosen facts; no vehicle or SOC is assumed while unset. */}
                {intent.evParams ? (
                  <>
                    <div className="text-xs font-black text-azure-950 mt-0.5">{intent.evParams.vehicleModel}</div>
                    <div className="text-[11px] font-semibold text-azure-700 mt-0.5">
                      Starting at {intent.evParams.startingSocPercent}% SoC • {intent.evParams.acComfortLevel} AC Load
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] font-semibold text-azure-700 mt-0.5" data-testid="summary-ev-facts-missing">
                    Vehicle and current battery level not set yet (step 5).
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl">
                <div className="text-[10px] font-black uppercase text-amber-800 tracking-wider">
                  Scenic Petrol Specs
                </div>
                <div className="text-xs font-black text-amber-950 mt-0.5">
                  {intent.touristParams?.vehicleFuelType || 'PETROL'} • {intent.touristParams?.fuelMileageKmpl || 16} km/l
                </div>
                <div className="text-[11px] font-semibold text-amber-800 mt-0.5 capitalize">
                  {intent.touristParams?.scenicCorridorPreference?.replace('_', ' ').toLowerCase()}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action CTA & data note */}
      <div className="pt-3 border-t border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Weather and safety notes are shown only when a source is available</span>
        </div>

        <button
          type="button"
          disabled={!canSubmit || isSubmitting}
          onClick={onGenerateTrip}
          className={`w-full py-4 rounded-2xl border-2 border-slate-900 text-sm font-black flex items-center justify-center gap-2 transition-all duration-200 min-h-[48px] ${
            canSubmit && !isSubmitting
              ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-neo hover:shadow-neo-lg active:translate-x-0.5 active:translate-y-0.5'
              : 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed'
          }`}
        >
          {isSubmitting ? (
            <>
              <Sparkles className="w-4 h-4 animate-spin text-slate-900" />
              <span>Synthesizing Journey...</span>
            </>
          ) : (
            <>
              <span>Generate AI Journey</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
