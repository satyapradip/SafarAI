'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarCheck,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { ChargingStationDto, ChargingSessionDto, VehicleDto } from '@safarai/types';
import { apiClient, ApiError, getSessionEpoch } from '@/lib/api-client';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { CHARGING_HOLDS_PATH, formatHoldDateTime, listChargingHolds, HOLD_REQUEST_TIMEOUT_MS } from '@/lib/charging-holds';
import { StationBookingSkeleton } from '@/components/ui/skeletons/StationBookingSkeleton';
import { useAuth } from '@/providers/AuthProvider';
import {
  NO_VEHICLE_FOR_HOLD,
  SIGN_IN_FOR_HOLD,
  SLOT_GRID_NOTE,
  type SlotCell,
  describeSlotHold,
  availableStarts,
  commonHoldTariff,
  matchesOpenHold,
  type HoldSelection,
  slotCellLabel,
} from '@/lib/slot-hold';

export default function BookSlotPage() {
  const { id: stationId } = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  if (isLoading) return <StationBookingSkeleton />;
  return <BookingForm key={`${stationId}:${user?.id}:${getSessionEpoch()}`} stationId={stationId} userId={user?.id} />;
}

function BookingForm({ stationId, userId }: { stationId: string; userId?: string }) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
  const [vehicleChoice, setVehicleChoice] = useState('');
  const [slotChoice, setSlotChoice] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<'30' | '60'>('30');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<HoldSelection | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<ChargingSessionDto | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const stationQuery = useQuery({
    queryKey: ['hold-station', stationId],
    queryFn: ({ signal }) => apiClient<ChargingStationDto>(`/stations/${stationId}`, { signal }),
    retry: false,
  });
  const vehicleQuery = useQuery({
    queryKey: ['hold-vehicles', userId, getSessionEpoch()],
    queryFn: ({ signal }) => apiClient<VehicleDto[]>('/vehicles', { signal }),
    enabled: Boolean(userId),
    retry: false,
  });
  const grid = useQuery({
    queryKey: ['hold-slots', stationId, selectedDate],
    queryFn: ({ signal }) => apiClient<{ slots: SlotCell[] }>(`/stations/${stationId}/slots?date=${selectedDate}`, { signal }),
    enabled: Boolean(selectedDate),
    retry: false,
  });
  const station = stationQuery.data;
  const vehicles = vehicleQuery.isSuccess ? vehicleQuery.data : [];
  const selectedVehicleId = vehicles.find(v => v.id === vehicleChoice)?.id ?? vehicles.at(0)?.id;
  const slotGrid = grid.isSuccess && !grid.isFetching ? grid.data.slots : [];
  const starts = availableStarts(slotGrid, durationMinutes, Date.now());
  const preferredStart = slotChoice || slotGrid.find(slot => starts.has(slot.startTime))?.startTime;
  const selectedSlotStart = preferredStart && starts.has(preferredStart) ? preferredStart : undefined;
  const tariff = commonHoldTariff(station?.connectors ?? []);
  const estimatedKwh = station?.maxPowerKw == null ? null : station.maxPowerKw * Number(durationMinutes) / 60 * 0.85;
  const estimatedCost = estimatedKwh === null || tariff === null ? null : Math.round(estimatedKwh * tariff);

  async function reconcile(selection: HoldSelection, signal: AbortSignal) {
    setUncertain(selection);
    setError('Checking your hold history for the requested interval…');
    try {
      const history = await listChargingHolds(selection.userId, signal);
      if (signal.aborted) return;
      const match = history.find(hold => matchesOpenHold(hold, selection));
      if (match) {
        setBookingSuccess(match);
        setError(null);
      } else {
        setError('Your latest history contains no matching active hold. Check the refreshed slot grid before trying again.');
        void grid.refetch();
      }
      setUncertain(null);
    } catch {
      if (!signal.aborted) setError('The hold could not be confirmed. Check your history before recording another hold.');
    }
  }

  async function submit() {
    if (pending.current || bookingSuccess || !userId) return;
    const controller = new AbortController();
    pending.current = controller;
    setIsSubmitting(true);
    setError(null);
    try {
      if (uncertain) {
        await reconcile(uncertain, controller.signal);
        return;
      }
      if (!selectedVehicleId || !selectedSlotStart || Date.parse(selectedSlotStart) <= Date.now()) {
        setError('Choose a vehicle and a future interval with available capacity.');
        return;
      }
      const selection: HoldSelection = { stationId, userId, vehicleId: selectedVehicleId, slotStartTime: selectedSlotStart, durationMinutes };
      try {
        const result = await apiClient<ChargingSessionDto>(`/stations/${stationId}/book`, {
          method: 'POST',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(HOLD_REQUEST_TIMEOUT_MS)]),
          body: JSON.stringify({ vehicleId: selectedVehicleId, slotStartTime: selectedSlotStart, durationMinutes }),
        });
        if (controller.signal.aborted) return;
        if (matchesOpenHold(result, selection) && result.holdKind === 'LOCAL_HOLD' && result.operatorConfirmed === false) {
          setBookingSuccess(result);
          return;
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && [400, 401, 403, 404, 429].includes(err.statusCode)) {
          setError(err.message);
          return;
        }
      }
      await reconcile(selection, controller.signal);
    } finally {
      if (!controller.signal.aborted) setIsSubmitting(false);
      pending.current = null;
    }
  }

  if (stationQuery.isPending || (userId && vehicleQuery.isPending)) {
    return <StationBookingSkeleton />;
  }

  if (!station) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-surface rounded-3xl border border-slate-100 text-center space-y-4 shadow-sm">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Station details unavailable</h2>
        <Button onClick={() => void stationQuery.refetch()}>Try again</Button>
        <ButtonLink href="/stations" variant="secondary" className="mt-2">
          Return to Locator
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Back Nav */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-500 hover:text-azure-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Station Details</span>
        </button>

        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-extrabold border border-azure-100">
          <Sparkles className="w-3 h-3 text-amber-500" />
          {/* R1-E: a local SafarAI record, never a charger reservation (non-negotiable 6). */}
          <span>Local slot hold · not a charger reservation</span>
        </div>
      </div>

      {/* Main Reservation Card Container */}
      <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.6rem)] font-semibold tracking-tight leading-tight text-slate-900">
            Hold a Charging Slot in SafarAI
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            This station-wide hold does not select a connector or reserve a physical bay. Recorded in SafarAI only, at <span className="font-bold text-slate-800">{station.name}</span>{station.networkName ? ` (${station.networkName})` : ''}
          </p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Vehicle & Duration Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-slate-100">
          {/* Vehicle Select */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase text-slate-600 block tracking-wider" htmlFor="hold-car">1. Select vehicle</label>
            {vehicleQuery.isError ? (
              <div role="alert">Vehicles could not be loaded. <button onClick={() => void vehicleQuery.refetch()} className="underline">Try again</button></div>
            ) : vehicles.length > 0 ? (
              <select id="hold-car" aria-label="Vehicle" disabled={isSubmitting || Boolean(uncertain)}
                value={selectedVehicleId}
                onChange={(e) => setVehicleChoice(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-900 text-xs focus-visible:ring-2 focus-visible:ring-azure-500 cursor-pointer"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model}{v.batteryCapacityKwh == null ? '' : ` (${v.batteryCapacityKwh} kWh)`}
                  </option>
                ))}
              </select>
            ) : (
              <div
                className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 space-y-2"
                data-testid="hold-no-vehicle"
              >
                <p>{userId ? NO_VEHICLE_FOR_HOLD : SIGN_IN_FOR_HOLD}</p>
                <Link href={userId ? `/stations/${stationId}` : '/login'} className="underline">
                  {userId ? 'Back to station details' : 'Sign in'}
                </Link>
              </div>
            )}
          </div>

          {/* Duration Select */}
          <div className="space-y-1.5">
            <span id="hold-duration" className="text-[11px] font-extrabold uppercase text-slate-600 block tracking-wider">2. Slot duration</span>
            <div role="group" aria-labelledby="hold-duration" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSubmitting || Boolean(uncertain)}
                aria-pressed={durationMinutes === '30'}
                onClick={() => setDurationMinutes('30')}
                className={`min-h-12 rounded-control text-sm font-semibold border transition ${
                  durationMinutes === '30'
                    ? 'bg-azure-600 text-white border-azure-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                30 Minutes
              </button>
              <button
                type="button"
                disabled={isSubmitting || Boolean(uncertain)}
                aria-pressed={durationMinutes === '60'}
                onClick={() => setDurationMinutes('60')}
                className={`min-h-12 rounded-control text-sm font-semibold border transition ${
                  durationMinutes === '60'
                    ? 'bg-azure-600 text-white border-azure-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                60 Minutes
              </button>
            </div>
          </div>
        </div>

        {/* Step 2: Date Selector & 30-Min Visual Slot Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="hold-date" className="text-[11px] font-extrabold uppercase text-slate-600 block tracking-wider">3. Choose a slot (India time)</label>
            <input
              id="hold-date" type="date" aria-label="Slot date" disabled={isSubmitting || Boolean(uncertain)}
              value={selectedDate}
              onChange={(e) => { setSlotChoice(''); setSelectedDate(e.target.value); }}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-sm font-semibold text-slate-800 focus-visible:ring-2 focus-visible:ring-azure-500"
            />
          </div>

          <p className="text-[11px] text-slate-500" data-testid="hold-grid-note">{SLOT_GRID_NOTE}</p>

          {grid.isError && <p role="alert">Slots could not be loaded. <button className="underline" onClick={() => void grid.refetch()}>Retry slots</button></p>}
          {grid.isFetching && <p role="status">Loading slots…</p>}
          {grid.isSuccess && !grid.isFetching && !starts.size && <p role="status">No available future interval for this duration. Choose another date or duration.</p>}
          {/* 30-Minute Interval Buttons Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 pt-2 max-h-64 overflow-y-auto pr-1">
            {slotGrid.map((slot) => {
              const startFormatted = new Date(slot.startTime).toLocaleTimeString([], {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
              });
              const isSelected = selectedSlotStart === slot.startTime;

              return (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={!starts.has(slot.startTime) || isSubmitting || Boolean(uncertain)}
                  onClick={() => setSlotChoice(slot.startTime)}
                  className={`p-2.5 rounded-2xl text-center border flex flex-col items-center justify-center transition ${
                    !starts.has(slot.startTime)
                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                      : isSelected
                      ? 'bg-gradient-to-r from-azure-600 to-sky-600 border-azure-600 text-white shadow-md shadow-azure-600/30 scale-105'
                      : 'bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <span className="text-xs font-extrabold">{startFormatted}</span>
                  <span className="text-[10px] font-semibold mt-0.5 opacity-90">
                    {slotCellLabel(slot)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Estimated Cost Summary & Confirmation Bar */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
              Estimated Energy & Cost
            </span>
            <div className="flex items-baseline space-x-2 mt-0.5">
              <span className="text-2xl font-extrabold text-slate-900">{estimatedCost === null ? 'Cost unknown' : `₹${estimatedCost}`}</span>
              <span className="text-xs font-bold text-emerald-600">
                {estimatedKwh === null ? '(power unknown)' : `(~${estimatedKwh.toFixed(1)} kWh at ${station.maxPowerKw} kW)`}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Tariff: {tariff === null ? 'unknown for this hold' : `₹${tariff}/kWh`} • Assumes 85% of the station’s maximum power throughout. SafarAI does not bill or start charging
            </p>
          </div>

          <Button
            onClick={submit}
            variant="primary"
            size="lg"
            disabled={isSubmitting || (!uncertain && (!selectedSlotStart || !selectedVehicleId))}
            isLoading={isSubmitting}
            className="shrink-0"
          >
            {!isSubmitting && <CalendarCheck className="w-4 h-4" aria-hidden="true" />}
            <span>{isSubmitting ? 'Checking…' : uncertain ? 'Check hold history' : 'Record Slot Hold'}</span>
          </Button>
        </div>
      </div>

      {bookingSuccess && (
        <Dialog
          open
          onClose={() => router.push('/stations')}
          aria-labelledby="slot-hold-recorded-title"
          aria-describedby="slot-hold-recorded-description"
          className="space-y-6 p-6 text-center sm:p-8"
        >
          {/* Animated Checkmark */}
          <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600 shadow-sm">
            <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
          </div>

          <div>
            <h2 id="slot-hold-recorded-title" className="text-xl font-extrabold text-slate-900 font-display">
              {describeSlotHold(bookingSuccess).title}
            </h2>
            <p id="slot-hold-recorded-description" className="mt-1 text-sm text-slate-700" data-testid="hold-provenance">
              {describeSlotHold(bookingSuccess).body}
            </p>
          </div>

          {/* Hold details */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200">
              <span className="font-bold text-slate-400">Hold reference</span>
              <span className="font-mono font-bold text-slate-800">
                {bookingSuccess.id.slice(0, 8).toUpperCase()}
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-extrabold text-slate-900">
                {bookingSuccess.stationName}
              </div>
              <div className="text-[11px] text-slate-500">
                Starts {formatHoldDateTime(bookingSuccess.slotStartTime) ?? 'unavailable'}
              </div>
              <div className="text-xs text-slate-700">
                Ends {formatHoldDateTime(bookingSuccess.slotEndTime) ?? 'unavailable'}
              </div>
              <div className="text-[11px] text-azure-600 font-bold">
                Vehicle: {bookingSuccess.vehicleModel}
              </div>
            </div>

            {/* R1-E: no operator integration exists, so there is no code to scan and nothing starts the charger. */}
          </div>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <ButtonLink id="hold-recorded-back-to-stations" href="/stations" variant="secondary" className="flex-1">
              Browse stations
            </ButtonLink>
            <ButtonLink id="hold-recorded-open-history" href={CHARGING_HOLDS_PATH} variant="primary" className="flex-1">
              My charging holds
            </ButtonLink>
          </div>
        </Dialog>
      )}
    </div>
  );
}
