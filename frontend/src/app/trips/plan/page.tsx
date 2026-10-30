'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Shield,
  RotateCcw,
} from 'lucide-react';
import {
  TripIntentRequest,
  TripIntentResponse,
  TripMode,
  GroupType,
  BudgetTier,
  DietaryPreference,
  TripInterest,
  TouristParams,
} from '@safarai/types';
import {
  EMPTY_PLACE,
  SAME_PLACE_MESSAGE,
  placeIssueMessage,
  queryOnlyDraft,
  readWizardPrefill,
  restorePlaceDraft,
  routeSelection,
  type PlaceDraft,
} from '@/lib/place-selection';
import { ModeSelectorCard } from '@/components/wizard/ModeSelectorCard';
import { EV_FACTS_REQUIRED, emptyEvDraft, toEvParams, type EvParamsDraft } from '@/lib/ev-inputs';
import { roughRoadDistanceKm } from '@/lib/trip-estimates';
import { StepRoute } from '@/components/wizard/StepRoute';
import { StepDates } from '@/components/wizard/StepDates';
import { StepGroupVibe } from '@/components/wizard/StepGroupVibe';
import { StepBudgetFood } from '@/components/wizard/StepBudgetFood';
import { EVParamSelector } from '@/components/wizard/EVParamSelector';
import { TouristParamSelector } from '@/components/wizard/TouristParamSelector';
import { WizardSummaryCard, type WizardIntentPreview } from '@/components/wizard/WizardSummaryCard';
import { apiClient } from '@/lib/api-client';

const TOTAL_STEPS = 5;
const ROUTE_STEP = 2;
// v3 stores each place as { query, selected }. v2 stored a bare waypoint whose coordinates could belong to a
// previously selected place (typing changed only the name), so v2 places come back as search text only.
const STORAGE_KEY = 'safarai_trip_intent_v3';
const LEGACY_STORAGE_KEY = 'safarai_trip_intent_v2';

const DEFAULT_TOURIST_PARAMS: TouristParams = {
  vehicleFuelType: 'PETROL',
  fuelMileageKmpl: 15.5,
  travelPace: 'BALANCED',
  scenicCorridorPreference: 'COASTAL',
};

export default function TripPlanPage() {
  const router = useRouter();

  // Wizard Step State (1 to 5)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  // Form State
  const [mode, setMode] = useState<TripMode>('EV');
  // No preset places: each must be chosen from search results (lib/place-selection.ts).
  const [originDraft, setOriginDraft] = useState<PlaceDraft>(EMPTY_PLACE);
  const [destinationDraft, setDestinationDraft] = useState<PlaceDraft>(EMPTY_PLACE);
  const [showRouteErrors, setShowRouteErrors] = useState(false);
  const [startDate, setStartDate] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [durationDays, setDurationDays] = useState<number>(2);
  const [groupType, setGroupType] = useState<GroupType>('COUPLE');
  const [travelerCount, setTravelerCount] = useState<number>(2);
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('BALANCED');
  const [dietaryPreferences, setDietaryPreferences] = useState<DietaryPreference[]>([
    'LOCAL_FLAVORS',
  ]);
  const [interests, setInterests] = useState<TripInterest[]>(['NATURE', 'FOOD']);
  // R1-G5 (D5): no preset vehicle or SOC (previously 40.5 kWh at 90 %). Facts count only once chosen.
  const [evParams, setEvParams] = useState<EvParamsDraft>(emptyEvDraft);
  const [touristParams, setTouristParams] = useState<TouristParams>(DEFAULT_TOURIST_PARAMS);

  const selection = routeSelection(originDraft, destinationDraft);
  const { origin, destination } = selection;

  // A labelled rough distance only (straight-line × 1.25). No drive time exists before route planning.
  const distanceKmEstimated = roughRoadDistanceKm(origin, destination);

  // Restore State from LocalStorage; a prefill link (?from=&to=) replaces the stored places.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const legacy = saved ? null : localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved || legacy) {
        const parsed = JSON.parse((saved ?? legacy) as string);
        if (parsed.mode) setMode(parsed.mode);
        if (saved) {
          setOriginDraft(restorePlaceDraft(parsed.originDraft));
          setDestinationDraft(restorePlaceDraft(parsed.destinationDraft));
        } else {
          setOriginDraft(queryOnlyDraft(parsed.origin?.name));
          setDestinationDraft(queryOnlyDraft(parsed.destination?.name));
        }
        if (parsed.startDate) setStartDate(parsed.startDate);
        if (parsed.durationDays) setDurationDays(parsed.durationDays);
        if (parsed.groupType) setGroupType(parsed.groupType);
        if (parsed.travelerCount) setTravelerCount(parsed.travelerCount);
        if (parsed.budgetTier) setBudgetTier(parsed.budgetTier);
        if (parsed.dietaryPreferences) setDietaryPreferences(parsed.dietaryPreferences);
        if (parsed.interests) setInterests(parsed.interests);
        // Vehicle facts are not restored: a stored value may be an old default, and SOC is a live state.
        if (parsed.touristParams) setTouristParams(parsed.touristParams);
      }
    } catch {
      // Ignore storage read errors
    }
    // Read from the URL on the client only; this page needs no server-side search params.
    const prefill = readWizardPrefill(new URLSearchParams(window.location.search));
    if (prefill) {
      setOriginDraft(prefill.origin);
      setDestinationDraft(prefill.destination);
      setCurrentStep(ROUTE_STEP);
      // Applied once: drop the parameters so a reload restores the saved choices instead of the prefill text.
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  // Save State to LocalStorage on change
  useEffect(() => {
    try {
      const payload = {
        mode,
        originDraft,
        destinationDraft,
        startDate,
        durationDays,
        groupType,
        travelerCount,
        budgetTier,
        dietaryPreferences,
        interests,
        // Vehicle facts are not persisted (see the restore above).
        evParams: undefined,
        touristParams: mode === 'PETROL' ? touristParams : undefined,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    mode,
    originDraft,
    destinationDraft,
    startDate,
    durationDays,
    groupType,
    travelerCount,
    budgetTier,
    dietaryPreferences,
    interests,
    evParams,
    touristParams,
  ]);

  // Toggle Handlers
  const handleToggleInterest = (item: TripInterest) => {
    setInterests((prev) =>
      prev.includes(item) ? (prev.length > 1 ? prev.filter((i) => i !== item) : prev) : [...prev, item]
    );
  };

  const handleToggleDietary = (item: DietaryPreference) => {
    setDietaryPreferences((prev) =>
      prev.includes(item) ? (prev.length > 1 ? prev.filter((d) => d !== item) : prev) : [...prev, item]
    );
  };

  const handleResetForm = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Storage unavailable: the in-memory reset below still applies.
    }
    setCurrentStep(1);
    setMode('EV');
    setOriginDraft(EMPTY_PLACE);
    setDestinationDraft(EMPTY_PLACE);
    setShowRouteErrors(false);
    setSubmissionError(null);
    setDurationDays(2);
    setGroupType('COUPLE');
    setTravelerCount(2);
    setBudgetTier('BALANCED');
    setDietaryPreferences(['LOCAL_FLAVORS']);
    setInterests(['NATURE', 'FOOD']);
  };

  // The first problem with the route, for the error banner; null when both places are chosen and differ.
  const routeProblem = selection.originIssue
    ? placeIssueMessage('origin', selection.originIssue)
    : selection.destinationIssue
      ? placeIssueMessage('destination', selection.destinationIssue)
      : selection.samePlace
        ? SAME_PLACE_MESSAGE
        : null;

  // Steps after the route need both places chosen; otherwise the traveler is returned to the route step.
  const goToStep = (step: number) => {
    if (step > ROUTE_STEP && !selection.ready) {
      setShowRouteErrors(true);
      setCurrentStep(ROUTE_STEP);
      return;
    }
    setCurrentStep(step);
  };

  // Submit Intent to Backend API
  const handleGenerateTrip = async () => {
    setSubmissionError(null);
    // Never submit a place that was typed but not chosen, or stale coordinates (lib/place-selection.ts).
    if (!origin || !destination || !selection.ready) {
      setShowRouteErrors(true);
      setCurrentStep(ROUTE_STEP);
      setSubmissionError(routeProblem);
      return;
    }
    // An EV trip is submitted only with an explicitly chosen vehicle and a typed starting battery level.
    const chosenEvParams = toEvParams(evParams);
    if (mode === 'EV' && !chosenEvParams) {
      setSubmissionError(EV_FACTS_REQUIRED);
      return;
    }
    setIsSubmitting(true);

    const intentPayload: TripIntentRequest = {
      mode,
      origin,
      destination,
      startDate,
      durationDays,
      groupType,
      travelerCount,
      budgetTier,
      dietaryPreferences,
      interests,
      evParams: mode === 'EV' && chosenEvParams ? chosenEvParams : undefined,
      touristParams: mode === 'PETROL' ? touristParams : undefined,
    };

    try {
      const result = await apiClient<TripIntentResponse>('/trips/intent', {
        method: 'POST',
        body: JSON.stringify(intentPayload),
      });

      // Navigate to route planner / itinerary synthesis with session ID
      router.push(`/routes/planner?intentSession=${result.sessionId}`);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setSubmissionError(err.message);
      } else {
        setSubmissionError('Failed to initialize journey intent. Please verify details.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const compiledIntent: WizardIntentPreview = {
    mode,
    origin,
    destination,
    startDate,
    durationDays,
    groupType,
    travelerCount,
    budgetTier,
    dietaryPreferences,
    interests,
    evParams: mode === 'EV' ? toEvParams(evParams) ?? undefined : undefined,
    touristParams: mode === 'PETROL' ? touristParams : undefined,
  };

  const STEP_TITLES = [
    'Odyssey Engine',
    'Route & Corridor',
    'Calendar & Duration',
    'Party & Vibe',
    'Vehicle & Dining',
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-beige-50 via-slate-50 to-white text-slate-900 pb-20 sm:pb-12">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b-2 border-slate-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl border-2 border-slate-200 hover:border-slate-400 hover:bg-slate-50 transition-all text-slate-700"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-slate-950 flex items-center justify-center text-emerald-400 font-black text-sm border-2 border-slate-900">
                S
              </div>
              <span className="font-black text-base tracking-tight text-slate-900">
                Safar<span className="text-emerald-500">AI</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleResetForm}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset Form</span>
            </button>
            <span className="text-xs font-black px-3 py-1 bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              Step {currentStep} of {TOTAL_STEPS}
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Progress Tracker */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-2 max-w-3xl mx-auto mb-3 overflow-x-auto pb-2 sm:pb-0">
            {STEP_TITLES.map((title, idx) => {
              const stepNum = idx + 1;
              const isCompleted = stepNum < currentStep;
              const isCurrent = stepNum === currentStep;

              return (
                <button
                  key={stepNum}
                  type="button"
                  onClick={() => goToStep(stepNum)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="flex items-center gap-2 group shrink-0"
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black border-2 transition-all ${
                      isCurrent
                        ? 'bg-slate-900 text-white border-slate-900 shadow-neo ring-2 ring-emerald-400/30'
                        : isCompleted
                        ? 'bg-emerald-400 text-slate-950 border-slate-900 font-black'
                        : 'bg-white border-slate-200 text-slate-400 group-hover:border-slate-400'
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="w-4 h-4 stroke-[3]" /> : stepNum}
                  </div>
                  <span
                    className={`text-xs font-bold hidden md:inline tracking-tight ${
                      isCurrent ? 'text-slate-900' : isCompleted ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Progress Bar Line */}
          <div className="max-w-3xl mx-auto h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-slate-900 transition-all duration-300 rounded-full"
              style={{ width: `${(currentStep / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>

        {/* Error Alert */}
        {submissionError && (
          <div className="max-w-3xl mx-auto mb-6 p-4 bg-rose-50 border-2 border-rose-300 rounded-2xl text-xs sm:text-sm font-bold text-rose-900 flex items-center justify-between">
            <span>{submissionError}</span>
            <button
              type="button"
              onClick={() => setSubmissionError(null)}
              className="text-rose-500 hover:text-rose-700 text-xs font-black underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Active Step Interactive Form (7 Cols on Desktop) */}
          <div className="lg:col-span-7 space-y-6">
            {currentStep === 1 && (
              <ModeSelectorCard selectedMode={mode} onSelectMode={(m) => setMode(m)} />
            )}

            {currentStep === 2 && (
              <StepRoute
                originDraft={originDraft}
                destinationDraft={destinationDraft}
                onUpdateOrigin={setOriginDraft}
                onUpdateDestination={setDestinationDraft}
                selection={selection}
                showErrors={showRouteErrors}
                distanceKmEstimated={distanceKmEstimated}
              />
            )}

            {currentStep === 3 && (
              <StepDates
                startDate={startDate}
                durationDays={durationDays}
                onUpdateStartDate={setStartDate}
                onUpdateDurationDays={setDurationDays}
              />
            )}

            {currentStep === 4 && (
              <StepGroupVibe
                groupType={groupType}
                travelerCount={travelerCount}
                interests={interests}
                onUpdateGroupType={setGroupType}
                onUpdateTravelerCount={setTravelerCount}
                onToggleInterest={handleToggleInterest}
              />
            )}

            {currentStep === 5 && (
              <div className="space-y-8">
                {/* Mode-Specific Parameter Block First */}
                {mode === 'EV' ? (
                  <EVParamSelector evParams={evParams} onUpdateEvParams={setEvParams} />
                ) : (
                  <TouristParamSelector
                    touristParams={touristParams}
                    onUpdateTouristParams={setTouristParams}
                  />
                )}

                {/* Common Budget & Food Setup */}
                <StepBudgetFood
                  budgetTier={budgetTier}
                  dietaryPreferences={dietaryPreferences}
                  onUpdateBudgetTier={setBudgetTier}
                  onToggleDietary={handleToggleDietary}
                />
              </div>
            )}

            {/* Step Navigation Actions */}
            <div className="flex items-center justify-between pt-6 border-t border-slate-200">
              <button
                type="button"
                disabled={currentStep === 1}
                onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
                className={`px-5 py-3 rounded-2xl border-2 border-slate-900 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all ${
                  currentStep === 1
                    ? 'opacity-30 border-slate-300 text-slate-400 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-100 text-slate-900 shadow-neo active:translate-x-0.5 active:translate-y-0.5'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {currentStep < TOTAL_STEPS ? (
                <button
                  type="button"
                  onClick={() => goToStep(Math.min(TOTAL_STEPS, currentStep + 1))}
                  className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl border-2 border-slate-900 font-black text-xs sm:text-sm flex items-center gap-2 shadow-neo hover:shadow-neo-lg transition-all active:translate-x-0.5 active:translate-y-0.5"
                >
                  <span>Continue to Step {currentStep + 1}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGenerateTrip}
                  className="px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-2xl border-2 border-slate-900 font-black text-xs sm:text-sm flex items-center gap-2 shadow-neo hover:shadow-neo-lg transition-all active:translate-x-0.5 active:translate-y-0.5"
                >
                  {isSubmitting ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-spin text-slate-900" />
                      <span>Synthesizing...</span>
                    </>
                  ) : (
                    <>
                      <span>Synthesize AI Journey</span>
                      <Sparkles className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Live Sticky Summary Preview (5 Cols on Desktop) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <WizardSummaryCard
              intent={compiledIntent}
              distanceKmEstimated={distanceKmEstimated}
              isSubmitting={isSubmitting}
              onGenerateTrip={handleGenerateTrip}
              canSubmit={selection.ready}
            />

            <div className="p-4 bg-slate-100/80 border border-slate-200 rounded-2xl text-[11px] font-semibold text-slate-600 flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-slate-800 shrink-0" />
              <span>
                Zero loss: Your progress automatically persists across browser refreshes.
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
