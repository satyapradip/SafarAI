'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CalendarCheck,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { ChargingStationDto, ChargingSessionDto, VehicleDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { StationBookingSkeleton } from '@/components/ui/skeletons/StationBookingSkeleton';
import { useAuth } from '@/providers/AuthProvider';
import {
  NO_VEHICLE_FOR_HOLD,
  SIGN_IN_FOR_HOLD,
  SLOT_GRID_NOTE,
  type SlotCell,
  describeSlotHold,
  isSlotSelectable,
  slotCellLabel,
} from '@/lib/slot-hold';

export default function BookSlotPage() {
  const params = useParams();
  const router = useRouter();
  const stationId = params.id as string;
  const { user } = useAuth();

  const [station, setStation] = useState<ChargingStationDto | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [slotGrid, setSlotGrid] = useState<SlotCell[]>([]);

  const [selectedSlotStart, setSelectedSlotStart] = useState<string | null>(null);
  const [durationMinutes, setDurationMinutes] = useState<'30' | '60'>('30');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Success Confirmation State
  const [bookingSuccess, setBookingSuccess] = useState<ChargingSessionDto | null>(null);

  // Fetch Station & Vehicles
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        const [stationRes, vehiclesRes] = await Promise.all([
          apiClient<ChargingStationDto>(`/stations/${stationId}`),
          apiClient<VehicleDto[]>('/vehicles').catch(() => []),
        ]);

        const stationData = (stationRes as typeof stationRes & { data?: typeof stationRes })?.data || stationRes;
        setStation(stationData);
        const vehList = Array.isArray(vehiclesRes)
          ? vehiclesRes
          : (vehiclesRes as { data?: VehicleDto[] })?.data || [];
        if (vehList.length > 0) {
          setVehicles(vehList);
          setSelectedVehicleId(vehList[0].id);
        }
      } catch (err) {
        setError((err instanceof Error && err.message) || 'Failed to load booking details');
      } finally {
        setIsLoading(false);
      }
    }

    if (stationId) {
      loadData();
    }
  }, [stationId]);

  // Fetch Slot Availability Grid for Selected Date
  useEffect(() => {
    async function loadSlots() {
      try {
        const res = await apiClient<{ slots: SlotCell[] }>(`/stations/${stationId}/slots?date=${selectedDate}`);

        const slotData = (res as typeof res & { data?: typeof res })?.data || res;
        const slots = slotData?.slots || [];
        setSlotGrid(slots);
        // Auto-select first available slot if not selected
        const firstAvail = slots.find(isSlotSelectable);
        if (firstAvail) {
          setSelectedSlotStart(firstAvail.startTime);
        }
      } catch (err) {
        console.error('Failed to load slots:', err);
      }
    }

    if (stationId && selectedDate) {
      loadSlots();
    }
  }, [stationId, selectedDate]);

  // Dynamic Cost Calculation
  // UNKNOWN power/tariff => UNKNOWN estimate (null), never 0
  const estimatedKwh = station && station.maxPowerKw !== null
    ? Number(
        (
          Number(station.maxPowerKw) *
          (Number(durationMinutes) / 60) *
          0.85
        ).toFixed(1)
      )
    : null;

  const estimatedCost =
    station && estimatedKwh !== null && station.tariffPerKwh !== null
      ? Math.round(estimatedKwh * station.tariffPerKwh)
      : null;

  const handleConfirmBooking = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedSlotStart) {
      setError('Please select an available charging time slot.');
      return;
    }
    if (!selectedVehicleId) {
      setError(user ? NO_VEHICLE_FOR_HOLD : SIGN_IN_FOR_HOLD);
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await apiClient<ChargingSessionDto>(
        `/stations/${stationId}/book`,
        {
          method: 'POST',
          body: JSON.stringify({
            vehicleId: selectedVehicleId,
            slotStartTime: selectedSlotStart,
            durationMinutes,
          }),
        }
      );

      const bookingData = (res as typeof res & { data?: typeof res })?.data || res;
      setBookingSuccess(bookingData);
    } catch (err) {
      setError((err instanceof Error && err.message) || 'The slot hold could not be recorded. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <StationBookingSkeleton />;
  }

  if (!station) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-white rounded-3xl border border-slate-100 text-center space-y-4 shadow-sm">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Station Not Found</h2>
        <Link href="/stations">
          <Button variant="outline" className="rounded-xl mt-2">
            Return to Locator
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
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
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">
            Hold a Charging Slot in SafarAI
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Recorded in SafarAI only, at <span className="font-bold text-slate-800">{station.name}</span> (
            {station.networkName})
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Vehicle & Duration Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-slate-100">
          {/* Vehicle Select */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase text-slate-400 block tracking-wider">
              1. Select Vehicle
            </label>
            {vehicles.length > 0 ? (
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-azure-500 cursor-pointer"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.batteryCapacityKwh} kWh)
                  </option>
                ))}
              </select>
            ) : (
              <div
                className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 space-y-2"
                data-testid="hold-no-vehicle"
              >
                <p>{user ? NO_VEHICLE_FOR_HOLD : SIGN_IN_FOR_HOLD}</p>
                <Link href={user ? `/stations/${stationId}` : '/login'} className="underline">
                  {user ? 'Back to station details' : 'Sign in'}
                </Link>
              </div>
            )}
          </div>

          {/* Duration Select */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase text-slate-400 block tracking-wider">
              2. Slot Duration
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDurationMinutes('30')}
                className={`py-2.5 rounded-2xl text-xs font-extrabold border transition-all ${
                  durationMinutes === '30'
                    ? 'bg-azure-600 text-white border-azure-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                ⚡ 30 Minutes
              </button>
              <button
                type="button"
                onClick={() => setDurationMinutes('60')}
                className={`py-2.5 rounded-2xl text-xs font-extrabold border transition-all ${
                  durationMinutes === '60'
                    ? 'bg-azure-600 text-white border-azure-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                ⚡⚡ 60 Minutes (Full)
              </button>
            </div>
          </div>
        </div>

        {/* Step 2: Date Selector & 30-Min Visual Slot Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-extrabold uppercase text-slate-400 block tracking-wider">
              3. Choose Time Slot
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
            />
          </div>

          <p className="text-[11px] text-slate-500" data-testid="hold-grid-note">{SLOT_GRID_NOTE}</p>

          {/* 30-Minute Interval Buttons Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 pt-2 max-h-64 overflow-y-auto pr-1">
            {slotGrid.map((slot, idx) => {
              const startFormatted = new Date(slot.startTime).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const isSelected = selectedSlotStart === slot.startTime;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!isSlotSelectable(slot)}
                  onClick={() => setSelectedSlotStart(slot.startTime)}
                  className={`p-2.5 rounded-2xl text-center border flex flex-col items-center justify-center transition-all ${
                    !isSlotSelectable(slot)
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
                {estimatedKwh === null ? '(power unknown)' : `(~${estimatedKwh} kWh at ${station.maxPowerKw} kW)`}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Tariff: {station.tariffPerKwh === null ? 'unknown' : `₹${station.tariffPerKwh}/kWh`} • Estimate only: SafarAI does not bill or start charging
            </p>
          </div>

          <Button
            onClick={handleConfirmBooking}
            disabled={isSubmitting || !selectedSlotStart || !selectedVehicleId}
            className="py-6 px-8 rounded-2xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-extrabold shadow-lg shadow-azure-600/30 gap-2 shrink-0 transform hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>{isSubmitting ? 'Recording...' : 'Record Slot Hold'}</span>
          </Button>
        </div>
      </div>

      {/* Confirmation Modal Pass */}
      {bookingSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100 text-center space-y-6 animate-in fade-in zoom-in duration-300">
            {/* Animated Checkmark */}
            <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600 shadow-sm">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-slate-900 font-display">
                {describeSlotHold(bookingSuccess).title}
              </h3>
              <p className="text-xs text-slate-500 mt-1" data-testid="hold-provenance">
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
                  Time: {new Date(bookingSuccess.slotStartTime).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  –{' '}
                  {new Date(bookingSuccess.slotEndTime).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div className="text-[11px] text-azure-600 font-bold">
                  Vehicle: {bookingSuccess.vehicleModel}
                </div>
              </div>

              {/* R1-E: no operator integration exists, so there is no code to scan and nothing starts the charger. */}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center space-x-3 pt-2">
              <Link href="/dashboard" className="flex-1">
                <Button variant="outline" className="w-full rounded-2xl text-xs font-bold">
                  Go to Dashboard
                </Button>
              </Link>
              <Link href="/stations" className="flex-1">
                <Button className="w-full rounded-2xl text-xs font-extrabold bg-azure-600 hover:bg-azure-700 text-white">
                  Done
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
