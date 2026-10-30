'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  Phone,
  ShieldAlert,
  MapPin,
  X,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Dialog } from '@/components/ui/dialog';
import { SosIncidentResponse } from '@safarai/types';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_LOCATION_REQUIRED,
  SOS_LOCATION_SENT_NOTE,
  type DeviceLocationFix,
  describeFixWhenSent,
  describeLocationFix,
  describeRecordedIncident,
  describeRecordedLocation,
  describeSosRecordFailure,
} from '@/lib/emergency';

interface QuickSOSButtonProps {
  /** A real device position fix with its accuracy and time, or null when none exists. Never a default location. */
  currentLocation: DeviceLocationFix | null;
  /** Battery level from a real source; omitted when unknown. */
  currentSocPercent?: number;
  tripId?: string;
  onSosTriggered?: (incident: SosIncidentResponse) => void;
}

export function QuickSOSButton({
  currentLocation,
  currentSocPercent,
  tripId,
  onSosTriggered,
}: QuickSOSButtonProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Clock for the fix age, refreshed while the SOS panel is open.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!isModalOpen) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [isModalOpen]);
  const fixDescription = describeLocationFix(currentLocation, nowMs);
  // The fix's accuracy and age at the moment the alert was sent; kept so they stay visible after recording.
  const [sentFix, setSentFix] = useState<ReturnType<typeof describeFixWhenSent>>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [incident, setIncident] = useState<SosIncidentResponse | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordNeedsSignIn, setRecordNeedsSignIn] = useState(false);

  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const HOLD_DURATION_MS = 3000;

  // Sound chime synthesizer for emergency activation
  const playAlertChime = () => {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3); // A4
      gain.gain.setValueAtTime(0.5, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Audio context might be restricted before interaction
    }
  };

  const startHold = (e: React.MouseEvent | React.TouchEvent | React.KeyboardEvent) => {
    e.preventDefault();
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    setIsHolding(true);
    setProgress(0);
    startTimeRef.current = Date.now();

    progressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min((elapsed / HOLD_DURATION_MS) * 100, 100);
      setProgress(pct);
      if (pct >= 100) {
        triggerSosActivation();
      }
    }, 50);
  };

  const cancelHold = () => {
    setIsHolding(false);
    setProgress(0);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
  };

  const triggerSosActivation = async () => {
    cancelHold();
    playAlertChime();
    const sentAtMs = Date.now();
    // Set with the panel opening so its first render already shows the real fix age.
    setNowMs(sentAtMs);
    setIsModalOpen(true);
    setIncident(null);
    setSentFix(null);
    setRecordError(null);
    setRecordNeedsSignIn(false);

    // The SOS contract needs real coordinates. Without a device fix nothing is sent or invented.
    if (!currentLocation) {
      setRecordError(SOS_LOCATION_REQUIRED);
      return;
    }

    setSentFix(describeFixWhenSent(currentLocation, sentAtMs));
    setIsSubmitting(true);
    try {
      const recorded = await apiClient<SosIncidentResponse>('/sos', {
        method: 'POST',
        body: JSON.stringify({
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
          ...(typeof currentSocPercent === 'number' ? { currentSocPercent } : {}),
          vehicleMode: 'EV',
          ...(tripId ? { tripId } : {}),
          notes: 'SOS held from the Live Trip screen',
        }),
      });
      setIncident(recorded);
      onSosTriggered?.(recorded);
    } catch (err) {
      // No incident ID, landmark or safe haven is invented when recording fails. A guest is offered
      // sign-in (R1-F).
      const failure = describeSosRecordFailure(err);
      setRecordError(failure.message);
      setRecordNeedsSignIn(failure.needsSignIn);
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, []);

  // SVG parameters for the circular progress ring
  const circleRadius = 24;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <>
      {/* 3-Second Hold SOS Trigger Button */}
      <div className="relative inline-flex items-center">
        <button
          type="button"
          onMouseDown={startHold}
          onMouseUp={cancelHold}
          onMouseLeave={cancelHold}
          onTouchStart={startHold}
          onTouchEnd={cancelHold}
          onTouchCancel={cancelHold}
          // Keyboard: the same press-and-hold guard with Space or Enter (WCAG 2.1.1). Key repeat is ignored.
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e);
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') cancelHold();
          }}
          onBlur={cancelHold}
          aria-label="Emergency SOS. Press and hold for 3 seconds."
          className={`relative group flex items-center justify-center w-14 h-14 rounded-full border-2 transition-transform duration-200 select-none ${
            isHolding
              ? 'scale-110 border-red-400 bg-red-950 shadow-[0_0_30px_rgba(239,68,68,0.9)]'
              : 'border-red-500/80 bg-red-900/60 hover:bg-red-800/80 shadow-[0_0_15px_rgba(239,68,68,0.4)]'
          }`}
          title="Hold 3 seconds for Emergency SOS"
          data-testid="sos-button"
        >
          {/* Circular Progress Ring */}
          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 60 60">
            <circle
              cx="30"
              cy="30"
              r={circleRadius}
              fill="none"
              stroke="#ef4444"
              strokeWidth="4"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-75"
            />
          </svg>

          {/* Center SOS text and icon */}
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <AlertOctagon className="h-4 w-4 text-red-100" />
            <span className="text-[10px] font-black text-white tracking-wider">
              {isHolding ? `${Math.ceil((HOLD_DURATION_MS * (1 - progress / 100)) / 1000)}s` : 'SOS'}
            </span>
          </div>
        </button>

        {isHolding && (
          <div className="absolute left-16 top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1 rounded bg-black/90 border border-red-500/60 text-xs font-bold text-red-300 shadow-xl pointer-events-none animate-pulse">
            Hold to record an SOS alert ({Math.round(progress)}%)
          </div>
        )}
      </div>

      {/* ================= EMERGENCY MODAL ================= */}
      {/* Modal dialog (components/ui/dialog.tsx): focus trap, Escape and backdrop close, focus returns to the SOS button. */}
      <Dialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        aria-labelledby="quick-sos-title"
        className="rounded-3xl bg-slate-950 border-2 border-red-600 p-6"
      >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-red-900/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-red-600/30 border border-red-500 text-red-400">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="quick-sos-title" className="text-xl font-black text-red-400">SOS alert</h3>
                  <p className="text-xs text-slate-400">Call a helpline directly for help</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close SOS panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs text-amber-200 font-semibold" data-testid="sos-dispatch-not-connected">
              {SOS_DISPATCH_NOT_CONNECTED}
            </p>

            {/* Coordinates (a real device fix only) & recording state */}
            <div className="mt-4 p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2 text-slate-300">
                <MapPin className="h-4 w-4 text-cyan-400 flex-shrink-0" />
                <span data-testid="quick-sos-location">
                  {incident
                    ? describeRecordedLocation(incident)
                    : currentLocation
                      ? `${currentLocation.latitude.toFixed(5)}°, ${currentLocation.longitude.toFixed(5)}° (device) • ${fixDescription.detail}`
                      : 'Location not available'}
                </span>
              </div>
              {isSubmitting ? (
                <span className="flex items-center gap-1 text-amber-400 font-bold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Recording...
                </span>
              ) : incident ? (
                <span className="flex items-center gap-1 text-slate-200 font-bold">
                  <CheckCircle className="h-3.5 w-3.5" />
                  Recorded • Dispatch {incident.dispatch.state}
                </span>
              ) : null}
            </div>

            {incident && sentFix && (
              <p className="mt-2 text-[11px] text-slate-400" data-testid="quick-sos-sent-fix">
                {sentFix.detail}
                {sentFix.warning && (
                  <span className="block mt-1 text-xs font-bold text-amber-300" role="status">
                    {sentFix.warning}
                  </span>
                )}
              </p>
            )}
            {!incident && currentLocation && fixDescription.warning && (
              <p className="mt-2 text-xs font-bold text-amber-300" role="status" data-testid="quick-sos-location-warning">
                {fixDescription.warning}
              </p>
            )}
            {!incident && currentLocation && (
              <p className="mt-1 text-[11px] text-slate-400">{SOS_LOCATION_SENT_NOTE}</p>
            )}

            {incident && (
              <p className="mt-3 text-xs text-slate-300" data-testid="sos-recorded-incident">
                {describeRecordedIncident(incident).title}. {describeRecordedIncident(incident).body}
              </p>
            )}
            {recordError && (
              <p className="mt-3 text-xs font-bold text-rose-300" role="alert" data-testid="sos-record-failed">
                {recordError}
                {recordNeedsSignIn && (
                  <Link href="/login" className="mt-2 block underline text-rose-200" data-testid="sos-sign-in">
                    Sign in to record SOS alerts
                  </Link>
                )}
              </p>
            )}

            {/* National emergency numbers */}
            <div className="mt-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                National emergency numbers (India)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(incident?.helplines ?? NATIONAL_HELPLINES_FALLBACK).map((h) => (
                  <a
                    key={h.number}
                    href={`tel:${h.number}`}
                    className="flex items-center justify-between p-3 rounded-xl bg-red-900/40 border border-red-700/60 hover:bg-red-800/60 transition text-left"
                  >
                    <div>
                      <div className="text-sm font-bold text-red-200">{h.name} ({h.number})</div>
                      <div className="text-[11px] text-slate-400">{h.description}</div>
                    </div>
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-red-600 text-white">
                      <Phone className="h-4 w-4" />
                    </div>
                  </a>
                ))}
              </div>
            </div>

            {/* Dismiss Button */}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition"
              >
                Close
              </button>
            </div>
      </Dialog>
    </>
  );
}
