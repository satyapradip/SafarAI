'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowRight, BatteryCharging, Car, Fuel, LocateFixed, PencilLine, RotateCcw } from 'lucide-react';
import { CONNECTOR_TYPES, type TripIntentResponse } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { PlaceSearchField } from '@/components/wizard/PlaceSearchField';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Chip, FieldGroup, OptionCard, PlannerSection } from '@/components/planner/PlannerParts';
import { PlannerSummary } from '@/components/planner/PlannerSummary';
import { deviceLocationMessage, requestDeviceLocation } from '@/lib/device-location';
import { readWizardPrefill, routeSelection, selectPlace, type PlaceDraft } from '@/lib/place-selection';
import { CONDITION_LIMITS, CONNECTOR_LABELS, conditionsToDraft, loadTripConditions, saveTripConditions, tripResultsHref, isTripPlanId } from '@/lib/trip-plan';
import {
  BUDGET_TIERS,
  DIETARY_OPTIONS,
  DRAFT_STORAGE_KEY,
  DURATION_LIMITS,
  FIELD_ORDER,
  GROUP_TYPES,
  INTEREST_OPTIONS,
  LEGACY_DRAFT_KEYS,
  PREFERENCE_LABELS,
  SOC_LIMITS,
  TRAVELER_LIMITS,
  draftToStore,
  emptyPlannerForm,
  formFromIntent,
  localIsoDate,
  restoreDraft,
  validatePlannerForm,
  type PlannerErrors,
  type PlannerField,
  type PlannerForm,
  type SavedVehicleOption,
} from '@/lib/trip-planner-form';
import { TRIP_SESSION_UNAVAILABLE, intentLoadFailure } from '@/lib/trip-session';

/**
 * Trip planner (DOCS/PAGES.md §5.7, DESIGN.md §12, DEC-065). One page instead of the five-step wizard: route,
 * vehicle and battery, driving conditions, itinerary preferences, with a live summary. Submitting creates a
 * trip-intent session (POST /trips/intent) and opens its results (/trips/[id]). Every control maps to a field
 * the backend accepts; nothing is prefilled with an assumed vehicle, battery level or trip condition.
 */
const TEMPERATURE_SUGGESTIONS = [15, 25, 35] as const;

export default function TripPlanPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [form, setForm] = useState<PlannerForm>(emptyPlannerForm);
  const [errors, setErrors] = useState<PlannerErrors>({});
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef<AbortController | null>(null);
  const locationRevision = useRef(0);
  const replanApplied = useRef(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [replanSessionId, setReplanSessionId] = useState<string | null>(null);
  const [replanNotice, setReplanNotice] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    submittingRef.current?.abort();
    locationRevision.current++;
  }, []);

  function cancelLocation() {
    locationRevision.current++;
    setLocating(false);
    setLocationMessage(null);
  }

  function markEdited() {
    replanApplied.current = true;
    if (submittingRef.current) {
      submittingRef.current.abort();
      submittingRef.current = null;
      setIsSubmitting(false);
    }
    setSubmitError(null);
  }

  function update(patch: Partial<PlannerForm>) {
    markEdited();
    if (patch.origin !== undefined) cancelLocation();
    setForm((f) => ({ ...f, ...patch }));
  }

  function updateConditions(patch: Partial<PlannerForm['conditions']>) {
    markEdited();
    setForm((f) => ({ ...f, conditions: { ...f.conditions, ...patch } }));
  }

  // Saved vehicles: signed-in travellers only. A failure offers no list (never an invented vehicle).
  const vehiclesQuery = useQuery({
    queryKey: ['planner', user?.id ?? null, 'vehicles'],
    queryFn: () => apiClient<SavedVehicleOption[]>('/vehicles'),
    enabled: Boolean(user),
  });
  const savedVehicles = useMemo(() => vehiclesQuery.data ?? [], [vehiclesQuery.data]);

  // Replanning a stored plan (?session=): the traveler's earlier entries, read back from the backend.
  const replanQuery = useQuery({
    queryKey: ['planner', 'replan', replanSessionId, user?.id ?? null],
    queryFn: async () => {
      try {
        return await apiClient<TripIntentResponse>(`/trips/intent/${encodeURIComponent(replanSessionId ?? '')}`);
      } catch (err) {
        throw intentLoadFailure(err);
      }
    },
    enabled: replanSessionId !== null && !authLoading,
  });

  // First load: a prefill link (?from=&to=) or a plan to edit (?session=), otherwise the saved draft.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const session = params.get('session');
    const prefill = readWizardPrefill(params);
    let base = emptyPlannerForm();
    try {
      const stored = localStorage.getItem(DRAFT_STORAGE_KEY) ?? LEGACY_DRAFT_KEYS.map((k) => localStorage.getItem(k)).find(Boolean) ?? null;
      if (!session && !prefill) base = restoreDraft(stored, base);
      else base = { ...restoreDraft(stored, base), origin: base.origin, destination: base.destination };
    } catch {
      // Storage unavailable: start empty.
    }
    if (prefill) base = { ...base, origin: prefill.origin, destination: prefill.destination };
    setForm(base);
    if (isTripPlanId(session)) setReplanSessionId(session);
    else if (session) setReplanNotice(TRIP_SESSION_UNAVAILABLE);
    // Applied once: drop the parameters so a reload restores the draft instead of the link.
    if (prefill || session) window.history.replaceState(window.history.state, '', window.location.pathname);
    setRestored(true);
  }, []);

  // Apply the replanned intent once it (and the saved vehicles, when signed in) are loaded.
  useEffect(() => {
    if (replanApplied.current || !replanQuery.data || (user && vehiclesQuery.isPending)) return;
    replanApplied.current = true;
    const intent = replanQuery.data.intent;
    let next = formFromIntent(intent, savedVehicles, emptyPlannerForm());
    try {
      const conditions = loadTripConditions(localStorage, replanQuery.data.sessionId);
      if (conditions) next = { ...next, conditions: conditionsToDraft(conditions) };
    } catch {
      // Storage unavailable: conditions are entered again.
    }
    setForm(next);
    setReplanNotice(next.mode === 'EV'
      ? 'Your earlier plan is loaded. Enter your battery level now, check the details and plan again.'
      : 'Your earlier plan is loaded. Check the details and plan again.');
  }, [replanQuery.data, savedVehicles, user, vehiclesQuery.isPending]);

  useEffect(() => {
    if (!replanApplied.current && replanQuery.error) setReplanNotice(replanQuery.error instanceof Error ? replanQuery.error.message : TRIP_SESSION_UNAVAILABLE);
  }, [replanQuery.error]);

  // Guests have no saved vehicles: their only option is entering the vehicle details.
  useEffect(() => {
    if (!authLoading && !user && form.mode === 'EV' && form.vehicle === null) {
      setForm((f) => ({ ...f, vehicle: { kind: 'manual' } }));
    }
  }, [authLoading, user, form.mode, form.vehicle]);

  // Save the draft (places, dates, mode, preferences only) after the first load.
  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, draftToStore(form));
    } catch {
      // Storage unavailable: nothing is kept between visits.
    }
  }, [form, restored]);

  // Re-validate as the traveler fixes things, once errors have been shown.
  const today = localIsoDate(new Date());
  useEffect(() => {
    if (!showErrors) return;
    const result = validatePlannerForm(form, savedVehicles, today);
    setErrors(result.ok ? {} : result.errors);
  }, [form, savedVehicles, showErrors, today]);

  const selection = routeSelection(form.origin, form.destination);
  const preview = selection.origin && selection.destination ? {
    kind:'preview', origin:{latitude:selection.origin.latitude,longitude:selection.origin.longitude},
    destination:{latitude:selection.destination.latitude,longitude:selection.destination.longitude},
  }:null;
  const roughDistanceKm = useQuery({
    queryKey:['trip-preview',preview],
    queryFn:({signal})=>apiClient<{roughDistanceKm:number|null}>('/routes/estimate',{method:'POST',body:JSON.stringify(preview),signal}),
    enabled:preview!==null,staleTime:600000,retry:false,
  }).data?.roughDistanceKm ?? null;
  const err = (field: PlannerField) => (showErrors ? errors[field] ?? null : null);

  const handleUseLocation = async () => {
    markEdited();
    const revision = ++locationRevision.current;
    setLocationMessage(null);
    setLocating(true);
    const result = await requestDeviceLocation(typeof navigator !== 'undefined' ? navigator.geolocation : undefined);
    if (revision !== locationRevision.current) return;
    setLocating(false);
    if (!result.ok) {
      setLocationMessage(deviceLocationMessage(result.reason));
      return;
    }
    const place = selectPlace({ name: 'Your current location', ...result.location });
    if (place) update({ origin: place });
  };

  const handleSwap = () => {
    markEdited();
    cancelLocation();
    setForm((f) => ({ ...f, origin: f.destination, destination: f.origin }));
  };

  const handleReset = () => {
    markEdited();
    cancelLocation();
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      LEGACY_DRAFT_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Storage unavailable: the in-memory reset still applies.
    }
    setForm(emptyPlannerForm());
    setErrors({});
    setShowErrors(false);
    setSubmitError(null);
    setReplanNotice(null);
  };

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (submittingRef.current) return; // one request per plan, even on a double click
    setSubmitError(null);
    const result = validatePlannerForm(form, savedVehicles, today);
    if (!result.ok) {
      setErrors(result.errors);
      setShowErrors(true);
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    replanApplied.current = true;
    cancelLocation();
    const controller = new AbortController();
    submittingRef.current = controller;
    setIsSubmitting(true);
    try {
      const created = await apiClient<TripIntentResponse>('/trips/intent', { method: 'POST', body: JSON.stringify(result.intent), signal: controller.signal });
      if (controller.signal.aborted) return;
      try {
        if (result.conditions) saveTripConditions(localStorage, created.sessionId, result.conditions);
        localStorage.setItem(
          'safarai_last_active_trip',
          JSON.stringify({
            originName: result.intent.origin.name,
            destinationName: result.intent.destination.name,
            originCoords: [result.intent.origin.latitude, result.intent.origin.longitude],
            destCoords: [result.intent.destination.latitude, result.intent.destination.longitude],
            tripId: created.sessionId,
            mode: result.intent.mode,
          })
        );
        window.dispatchEvent(new Event('safarai_active_trip_updated'));
      } catch {
        // Storage unavailable: the plan still opens; it is just not remembered on this device.
      }
      // Stays "submitting" until the results page replaces this one.
      // Back should reopen this submitted plan, even if a different tab updates the general draft.
      if (isTripPlanId(created.sessionId)) {
        window.history.replaceState(window.history.state, '', `/trips/plan?session=${encodeURIComponent(created.sessionId)}`);
      }
      router.push(tripResultsHref(created.sessionId, result.conditions));
    } catch (e) {
      if (controller.signal.aborted) return;
      submittingRef.current = null;
      setIsSubmitting(false);
      setSubmitError(e instanceof Error ? e.message : 'The trip could not be planned. Try again.');
    }
  };

  const errorList = showErrors ? FIELD_ORDER.filter((f) => errors[f]).map((f) => ({ field: f, message: errors[f] as string })) : [];
  const focusField = (field: PlannerField) => {
    const el = document.querySelector<HTMLElement>(`[data-field="${field}"] input, [data-field="${field}"] select, [data-field="${field}"] button`);
    el?.focus();
  };

  const isEv = form.mode === 'EV';

  return (
    <div className="pb-16 text-slate-900">
      {/* Page toolbar under the app shell header (the shell provides brand and navigation). */}
      <div className="sticky top-16 journey-overlay z-30 border-b border-slate-200">
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-1 px-3 sm:px-6 lg:px-8">
          <h1 className="font-display text-base font-semibold text-slate-900 sm:text-xl">Plan a trip</h1>
          <a href="#planner-summary" className="ml-auto inline-flex min-h-11 items-center text-sm font-semibold text-azure-700 underline underline-offset-4 lg:hidden">
            Trip summary
          </a>
          <Button variant="ghost" size="sm" onClick={handleReset} disabled={!restored} type="button">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Start over
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <p className="max-w-2xl text-base text-slate-700">
          Choose a start, destination and vehicle. For electric drives, you’ll see your estimated arrival charge and any assumptions behind it.
        </p>

        {replanNotice && (
          <Notice tone={replanQuery.isError ? 'warning' : 'info'} className="mt-5" data-testid="planner-replan-notice">
            {replanNotice}
          </Notice>
        )}

        {errorList.length > 0 && (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            role="alert"
            className="mt-5 rounded-card border border-crimson-600/30 bg-crimson-50 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
            data-testid="planner-error-summary"
          >
            <p className="font-semibold text-slate-900">
              {errorList.length === 1 ? 'One thing needs your attention' : `${errorList.length} things need your attention`}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {errorList.map(({ field, message }) => (
                <li key={field}>
                  <button type="button" onClick={() => focusField(field)} className="text-left underline underline-offset-2 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 rounded">
                    {message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* The server preview must not accept edits before the linked or stored draft is applied. */}
        <form noValidate inert={!restored} aria-busy={!restored} onSubmit={handleSubmit} className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          <div className="min-w-0 space-y-6">
            {/* 1. Route */}
            <PlannerSection step={1} id="route" title="Where are you going?" description="Choose both places from the search results.">
              <div data-field="origin" className="space-y-2">
                <PlaceSearchField
                  label="Starting point"
                  placeholder="City, area or address"
                  draft={form.origin}
                  onChange={(origin: PlaceDraft) => update({ origin })}
                  error={err('origin')}
                  showError={Boolean(err('origin'))}
                />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <button
                    type="button"
                    onClick={handleUseLocation}
                    disabled={locating}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control px-1 text-sm font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 disabled:opacity-60"
                  >
                    <LocateFixed className="h-4 w-4" aria-hidden="true" />
                    {locating ? 'Finding your location…' : 'Use my current location'}
                  </button>
                  <span className="text-xs text-slate-500">Asks your browser once; never on its own.</span>
                </div>
                {locationMessage && (
                  <p role="status" className="text-sm text-amber-700">
                    {locationMessage}
                  </p>
                )}
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap starting point and destination"
                  className="flex h-10 w-10 items-center justify-center rounded-pill border border-slate-200 bg-surface text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
                >
                  <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div data-field="destination">
                <PlaceSearchField
                  label="Destination"
                  placeholder="Where to?"
                  draft={form.destination}
                  onChange={(destination: PlaceDraft) => update({ destination })}
                  error={err('destination')}
                  showError={Boolean(err('destination'))}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div data-field="startDate">
                  <Field label="Start date" required error={err('startDate')}>
                    {(control) => (
                      // Chromium focuses the date segments inside the input, where :focus-visible does not apply.
                      <Input
                        {...control}
                        type="date"
                        min={today}
                        value={form.startDate}
                        onChange={(e) => update({ startDate: e.target.value })}
                        className="focus:border-azure-500 focus:ring-2 focus:ring-azure-500/30"
                      />
                    )}
                  </Field>
                </div>
                <div data-field="departureTime">
                  <Field label="Leaving at" hint="Optional. Times on your plan start from this." error={err('departureTime')}>
                    {(control) => (
                      <Input
                        {...control}
                        type="time"
                        value={form.departureTime}
                        onChange={(e) => update({ departureTime: e.target.value })}
                        className="focus:border-azure-500 focus:ring-2 focus:ring-azure-500/30"
                      />
                    )}
                  </Field>
                </div>
                <div data-field="durationDays">
                  <Field label="Days" required hint="1 to 7; the route is planned over these days." error={err('durationDays')}>
                    {(control) => (
                      <Input
                        {...control}
                        type="number"
                        inputMode="numeric"
                        min={DURATION_LIMITS.min}
                        max={DURATION_LIMITS.max}
                        value={form.durationDays}
                        onChange={(e) => update({ durationDays: Math.trunc(Number(e.target.value)) })}
                      />
                    )}
                  </Field>
                </div>
              </div>
            </PlannerSection>

            {/* 2. Vehicle */}
            <PlannerSection
              step={2}
              id="vehicle"
              title="Your vehicle"
              description={isEv ? 'Battery facts drive the energy and charging check.' : 'Open your day-by-day itinerary to estimate fuel use and cost with your own fuel economy and price.'}
            >
              <FieldGroup legend="What are you driving?">
                <div className="grid gap-3 sm:grid-cols-2">
                  <OptionCard type="radio" name="mode" checked={isEv} onChange={() => update({ mode: 'EV' })} title="Electric" description="Route, energy and charging" icon={<BatteryCharging className="h-5 w-5" />} />
                  <OptionCard type="radio" name="mode" checked={!isEv} onChange={() => update({ mode: 'PETROL' })} title="Petrol or diesel" description="Route and optional fuel estimate" icon={<Fuel className="h-5 w-5" />} />
                </div>
              </FieldGroup>

              {isEv && (
                <>
                  <div data-field="vehicle" className="motion-safe:animate-fadeIn">
                    <FieldGroup
                      legend="Vehicle"
                      error={err('vehicle')}
                      hint={user ? undefined : 'Sign in to use a vehicle saved on your account.'}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        {savedVehicles.map((v) => (
                          <OptionCard
                            key={v.id}
                            type="radio"
                            name="vehicle"
                            checked={form.vehicle?.kind === 'saved' && form.vehicle.vehicleId === v.id}
                            onChange={() => update({ vehicle: { kind: 'saved', vehicleId: v.id } })}
                            title={`${v.make} ${v.model}`}
                            description={`${v.batteryCapacityKwh} kWh rated · saved on your account`}
                            icon={<Car className="h-5 w-5" />}
                          />
                        ))}
                        <OptionCard
                          type="radio"
                          name="vehicle"
                          checked={form.vehicle?.kind === 'manual'}
                          onChange={() => update({ vehicle: { kind: 'manual' } })}
                          title="Enter vehicle details"
                          description="Name and battery capacity"
                          icon={<PencilLine className="h-5 w-5" />}
                        />
                      </div>
                      {user && vehiclesQuery.isError && (
                        <p className="text-sm text-amber-700">Your saved vehicles could not be loaded. Enter the vehicle details instead.</p>
                      )}
                    </FieldGroup>
                  </div>

                  {form.vehicle?.kind === 'manual' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div data-field="manualVehicleName">
                        <Field label="Vehicle name" required error={err('manualVehicleName')}>
                          {(control) => (
                            <Input {...control} autoComplete="off" placeholder="Make and model" value={form.manualVehicleName} onChange={(e) => update({ manualVehicleName: e.target.value })} />
                          )}
                        </Field>
                      </div>
                      <div data-field="manualCapacityKwh">
                        <Field label="Battery capacity (kWh)" required hint="From your vehicle documents." error={err('manualCapacityKwh')}>
                          {(control) => (
                            <Input {...control} type="number" inputMode="decimal" min={5} max={250} step="0.1" value={form.manualCapacityKwh} onChange={(e) => update({ manualCapacityKwh: e.target.value })} />
                          )}
                        </Field>
                      </div>
                    </div>
                  )}

                  <div data-field="startingSocPercent" className="sm:max-w-xs">
                    <Field label="Battery level now (%)" required hint="As shown in your car. Not stored." error={err('startingSocPercent')}>
                      {(control) => (
                        <Input
                          {...control}
                          type="number"
                          inputMode="numeric"
                          min={SOC_LIMITS.min}
                          max={SOC_LIMITS.max}
                          value={form.startingSocPercent}
                          onChange={(e) => update({ startingSocPercent: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                </>
              )}
            </PlannerSection>

            {/* 3. Driving conditions (EV) */}
            {isEv && (
              <PlannerSection step={3} id="conditions" title="Driving conditions" description="They change how much energy the trip takes. Enter what you expect.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div data-field="ambientTemperatureC" className="space-y-2">
                    <Field label="Outside temperature (°C)" required error={err('ambientTemperatureC')}>
                      {(control) => (
                        <Input
                          {...control}
                          type="number"
                          inputMode="numeric"
                          min={CONDITION_LIMITS.ambientTemperatureC.min}
                          max={CONDITION_LIMITS.ambientTemperatureC.max}
                          value={form.conditions.ambientTemperatureC}
                          onChange={(e) => updateConditions({ ambientTemperatureC: e.target.value })}
                        />
                      )}
                    </Field>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Quick temperature values">
                      {TEMPERATURE_SUGGESTIONS.map((t) => (
                        <Chip key={t} type="radio" name="temperature-suggestion" checked={form.conditions.ambientTemperatureC === String(t)} onChange={() => updateConditions({ ambientTemperatureC: String(t) })}>
                          <span className="font-mono tabular-nums">{t} °C</span>
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div data-field="payloadKg">
                    <Field label="Passengers and luggage (kg)" required hint="Everyone on board plus bags." error={err('payloadKg')}>
                      {(control) => (
                        <Input
                          {...control}
                          type="number"
                          inputMode="numeric"
                          min={CONDITION_LIMITS.payloadKg.min}
                          max={CONDITION_LIMITS.payloadKg.max}
                          value={form.conditions.payloadKg}
                          onChange={(e) => updateConditions({ payloadKg: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                </div>

                <div data-field="hvacActive">
                  <FieldGroup legend="Air conditioning" error={err('hvacActive')}>
                    <div className="flex flex-wrap gap-2">
                      <Chip type="radio" name="hvac" checked={form.conditions.hvacActive === true} onChange={() => updateConditions({ hvacActive: true })}>
                        On
                      </Chip>
                      <Chip type="radio" name="hvac" checked={form.conditions.hvacActive === false} onChange={() => updateConditions({ hvacActive: false, targetCabinTempC: '' })}>
                        Off
                      </Chip>
                    </div>
                  </FieldGroup>
                </div>
                {form.conditions.hvacActive === true && (
                  <div data-field="targetCabinTempC" className="sm:max-w-xs">
                    <Field label="Cabin temperature (°C)" required error={err('targetCabinTempC')}>
                      {(control) => (
                        <Input
                          {...control}
                          type="number"
                          inputMode="numeric"
                          min={CONDITION_LIMITS.targetCabinTempC.min}
                          max={CONDITION_LIMITS.targetCabinTempC.max}
                          value={form.conditions.targetCabinTempC}
                          onChange={(e) => updateConditions({ targetCabinTempC: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                )}

                <FieldGroup legend="Charging connectors your car accepts" hint="Optional. Leave all unticked if you are not sure: compatibility will be shown as unknown.">
                  <div className="flex flex-wrap gap-2">
                    {CONNECTOR_TYPES.map((c) => (
                      <Chip
                        key={c}
                        name="connectors"
                        checked={form.conditions.supportedConnectors.includes(c)}
                        onChange={() =>
                          updateConditions({
                            supportedConnectors: form.conditions.supportedConnectors.includes(c)
                              ? form.conditions.supportedConnectors.filter((x) => x !== c)
                              : [...form.conditions.supportedConnectors, c],
                          })
                        }
                      >
                        {CONNECTOR_LABELS[c]}
                      </Chip>
                    ))}
                  </div>
                </FieldGroup>

                <details className="group rounded-control border border-slate-200 bg-surface-subtle p-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 rounded">
                    More options <span className="font-normal text-slate-500">(energy use, arrival reserve)</span>
                  </summary>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div data-field="consumptionKwhPer100Km">
                      <Field label="Energy use (kWh per 100 km)" hint="Optional. Empty: SafarAI's general estimate, labelled as such." error={err('consumptionKwhPer100Km')}>
                        {(control) => (
                          <Input
                            {...control}
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min={CONDITION_LIMITS.consumptionKwhPer100Km.min}
                            max={CONDITION_LIMITS.consumptionKwhPer100Km.max}
                            value={form.conditions.consumptionKwhPer100Km}
                            onChange={(e) => updateConditions({ consumptionKwhPer100Km: e.target.value })}
                          />
                        )}
                      </Field>
                    </div>
                    <div data-field="reservePercent">
                      <Field label="Arrive with at least (%)" hint="Optional. Empty: the system default reserve." error={err('reservePercent')}>
                        {(control) => (
                          <Input
                            {...control}
                            type="number"
                            inputMode="numeric"
                            min={CONDITION_LIMITS.reservePercent.min}
                            max={CONDITION_LIMITS.reservePercent.max}
                            value={form.conditions.reservePercent}
                            onChange={(e) => updateConditions({ reservePercent: e.target.value })}
                          />
                        )}
                      </Field>
                    </div>
                  </div>
                </details>
              </PlannerSection>
            )}

            {/* 4. Itinerary preferences */}
            <PlannerSection
              step={isEv ? 4 : 3}
              id="preferences"
              title="Trip preferences"
              description="Used for the optional AI notes on your day-by-day plan."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div data-field="travelerCount">
                  <Field label="Travellers" error={err('travelerCount')}>
                    {(control) => (
                      <Input
                        {...control}
                        type="number"
                        inputMode="numeric"
                        min={TRAVELER_LIMITS.min}
                        max={TRAVELER_LIMITS.max}
                        value={form.travelerCount}
                        onChange={(e) => update({ travelerCount: Math.trunc(Number(e.target.value)) })}
                      />
                    )}
                  </Field>
                </div>
                <FieldGroup legend="Travelling as">
                  <div className="flex flex-wrap gap-2">
                    {GROUP_TYPES.map((g) => (
                      <Chip key={g} type="radio" name="group" checked={form.groupType === g} onChange={() => update({ groupType: g })}>
                        {PREFERENCE_LABELS.group[g]}
                      </Chip>
                    ))}
                  </div>
                </FieldGroup>
              </div>
              <FieldGroup legend="Interests" hint="At least one.">
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((i) => (
                    <Chip
                      key={i}
                      name="interests"
                      checked={form.interests.includes(i)}
                      onChange={() =>
                        update({
                          interests: form.interests.includes(i)
                            ? form.interests.length > 1
                              ? form.interests.filter((x) => x !== i)
                              : form.interests
                            : [...form.interests, i],
                        })
                      }
                    >
                      {PREFERENCE_LABELS.interest[i]}
                    </Chip>
                  ))}
                </div>
              </FieldGroup>
              <FieldGroup legend="Food" hint="At least one.">
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((d) => (
                    <Chip
                      key={d}
                      name="dietary"
                      checked={form.dietaryPreferences.includes(d)}
                      onChange={() =>
                        update({
                          dietaryPreferences: form.dietaryPreferences.includes(d)
                            ? form.dietaryPreferences.length > 1
                              ? form.dietaryPreferences.filter((x) => x !== d)
                              : form.dietaryPreferences
                            : [...form.dietaryPreferences, d],
                        })
                      }
                    >
                      {PREFERENCE_LABELS.dietary[d]}
                    </Chip>
                  ))}
                </div>
              </FieldGroup>
              <FieldGroup legend="Budget">
                <div className="flex flex-wrap gap-2">
                  {BUDGET_TIERS.map((b) => (
                    <Chip key={b} type="radio" name="budget" checked={form.budgetTier === b} onChange={() => update({ budgetTier: b })}>
                      {PREFERENCE_LABELS.budget[b]}
                    </Chip>
                  ))}
                </div>
              </FieldGroup>
            </PlannerSection>
          </div>

          <aside id="planner-summary" tabIndex={-1} className="scroll-mt-36 lg:sticky lg:top-36">
            <PlannerSummary form={form} savedVehicles={savedVehicles} roughDistanceKm={roughDistanceKm}>
              {submitError && (
                <Notice tone="critical" title="Could not plan this trip" data-testid="planner-submit-error">
                  {submitError}
                </Notice>
              )}
              <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting} disabled={isSubmitting} data-testid="planner-submit">
                {isSubmitting ? 'Planning your trip…' : submitError ? 'Try again' : 'Plan journey'}
                {!isSubmitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
              <p className="text-xs text-slate-500">
                Your plan is kept for 24 hours.{' '}
                {!user && (
                  <>
                    <Link href="/login?next=%2Ftrips%2Fplan" className="font-medium text-azure-700 underline underline-offset-2">
                      Sign in
                    </Link>{' '}
                    to use saved vehicles.
                  </>
                )}
              </p>
            </PlannerSummary>
          </aside>
        </form>
      </div>
    </div>
  );
}
