'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { AlertOctagon, FileText, MapPin, PhoneCall } from 'lucide-react';
import { SosIncidentResponse } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { loginHrefFor } from '@/lib/auth-routes';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { cn } from '@/lib/utils';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_LOCATION_REQUIRED,
  SOS_LOCATION_SENT_NOTE,
  SOS_RECORD_CONFIRM_BODY,
  SOS_RECORD_EXPLAINER,
  SOS_RECORD_TITLE,
  type DeviceLocationFix,
  describeFixWhenSent,
  describeLocationFix,
  describeRecordedIncident,
  describeRecordedLocation,
  describeSosRecordFailure,
  formatCoordinatesForSharing,
} from '@/lib/emergency';

interface QuickSOSButtonProps {
  /** A real device position fix with its accuracy and time, or null when none exists. Never a default location. */
  currentLocation: DeviceLocationFix | null;
  onSosTriggered?: (incident: SosIncidentResponse) => void;
}

/**
 * Live Trip emergency control (DEC-070). Pressing and holding for 3 seconds (pointer or keyboard) opens the help
 * panel — it records nothing, so an accidental press costs nothing. The panel puts the national numbers first;
 * saving an incident record (`POST /sos`) is a separate, confirmed action that the panel states notifies nobody.
 */
export function QuickSOSButton({ currentLocation, onSosTriggered }: QuickSOSButtonProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Clock for the fix age, refreshed while the panel is open.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!isModalOpen) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [isModalOpen]);
  const fixDescription = describeLocationFix(currentLocation, nowMs);
  // The fix's accuracy and age at the moment the record was sent; kept so they stay visible after saving.
  const [sentFix, setSentFix] = useState<ReturnType<typeof describeFixWhenSent>>(null);
  const [confirming, setConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [incident, setIncident] = useState<SosIncidentResponse | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordNeedsSignIn, setRecordNeedsSignIn] = useState(false);

  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const HOLD_DURATION_MS = 3000;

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
      if (pct >= 100) openHelpPanel();
    }, 50);
  };

  const cancelHold = () => {
    setIsHolding(false);
    setProgress(0);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
  };

  /** Opens the help panel. Nothing is sent. */
  const openHelpPanel = () => {
    cancelHold();
    setNowMs(Date.now());
    setIsModalOpen(true);
    setConfirming(false);
    setRecordError(null);
    setRecordNeedsSignIn(false);
  };

  /** Saves the incident record after the traveler confirmed it. */
  const saveRecord = async () => {
    setConfirming(false);
    setRecordError(null);
    setRecordNeedsSignIn(false);
    // The record needs real coordinates. Without a device fix nothing is sent or invented.
    if (!currentLocation) {
      setRecordError(SOS_LOCATION_REQUIRED);
      return;
    }
    const sentAtMs = Date.now();
    setNowMs(sentAtMs);
    setSentFix(describeFixWhenSent(currentLocation, sentAtMs));
    setIsSubmitting(true);
    try {
      const recorded = await apiClient<SosIncidentResponse>('/sos', {
        method: 'POST',
        body: JSON.stringify({
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
        }),
      });
      setIncident(recorded);
      onSosTriggered?.(recorded);
    } catch (err) {
      // No incident ID, landmark or safe haven is invented when saving fails. A guest is offered sign-in (R1-F).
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
          className={cn(
            'relative flex h-14 w-14 select-none items-center justify-center rounded-full border-2 text-white transition-transform duration-micro ease-standard',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-crimson-600 focus-visible:ring-offset-2',
            isHolding ? 'border-crimson-700 bg-crimson-700 motion-safe:scale-110' : 'border-crimson-600 bg-crimson-600 hover:bg-crimson-700'
          )}
          title="Hold 3 seconds for emergency help"
          data-testid="sos-button"
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
            <circle
              cx="30"
              cy="30"
              r={circleRadius}
              fill="none"
              stroke="white"
              strokeWidth="4"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </svg>
          <span className="pointer-events-none flex flex-col items-center justify-center" aria-hidden="true">
            <AlertOctagon className="h-4 w-4" />
            <span className="text-xs font-bold tracking-wide">
              {isHolding ? `${Math.ceil((HOLD_DURATION_MS * (1 - progress / 100)) / 1000)}s` : 'SOS'}
            </span>
          </span>
        </button>

        {isHolding && (
          <div className="pointer-events-none absolute left-16 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-control bg-obsidian px-2.5 py-1 text-xs font-semibold text-white" role="status">
            Keep holding to open emergency help
          </div>
        )}
      </div>

      {/* Modal dialog (components/ui/dialog.tsx): focus trap, Escape and backdrop close, focus returns to the SOS button. */}
      <Dialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        aria-labelledby="quick-sos-title"
        className="max-w-lg rounded-panel bg-surface p-6"
      >
        <h2 id="quick-sos-title" className="font-display text-xl font-semibold text-slate-900">
          Emergency help
        </h2>
        <p className="mt-1 text-sm text-slate-700" data-testid="sos-dispatch-not-connected">
          {SOS_DISPATCH_NOT_CONNECTED}
        </p>

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {(incident?.helplines ?? NATIONAL_HELPLINES_FALLBACK).map((h) => (
            <li key={h.number}>
              <a
                href={`tel:${h.number}`}
                className={cn(
                  'flex min-h-[56px] items-center justify-between gap-3 rounded-control border px-3 py-2',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-crimson-600 focus-visible:ring-offset-2',
                  h.number === '112' ? 'border-crimson-600/40 bg-crimson-50 hover:bg-crimson-50/70' : 'border-slate-200 hover:bg-surface-subtle'
                )}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">
                    {h.number} · {h.name}
                  </span>
                  <span className="block text-xs text-slate-600">{h.description}</span>
                </span>
                <PhoneCall className={cn('h-4 w-4 shrink-0', h.number === '112' ? 'text-crimson-600' : 'text-slate-400')} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-control bg-surface-subtle p-3 text-sm">
          <p className="flex items-start gap-2 text-slate-900" data-testid="quick-sos-location">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              {incident
                ? describeRecordedLocation(incident)
                : currentLocation
                  ? `${formatCoordinatesForSharing(currentLocation.latitude, currentLocation.longitude)} (device) · ${fixDescription.detail}`
                  : 'Location not available. Share it from the Live Trip screen, or tell the helpline where you are.'}
            </span>
          </p>
          {!incident && currentLocation && fixDescription.warning && (
            <p className="mt-2 text-xs font-medium text-amber-800" role="status" data-testid="quick-sos-location-warning">
              {fixDescription.warning}
            </p>
          )}
        </div>

        <div className="mt-5 border-t border-slate-200 pt-4" data-testid="quick-sos-record">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {SOS_RECORD_TITLE}
          </h3>
          <p className="mt-1 text-xs text-slate-600">{SOS_RECORD_EXPLAINER}</p>

          {incident ? (
            <Notice tone="warning" className="mt-3" data-testid="sos-recorded-incident">
              {describeRecordedIncident(incident).title}. {describeRecordedIncident(incident).body}
            </Notice>
          ) : confirming ? (
            <div className="mt-3 rounded-control border border-slate-200 p-3" role="group" aria-label="Confirm saving the record">
              <p className="text-sm text-slate-900">{SOS_RECORD_CONFIRM_BODY}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => void saveRecord()} data-testid="quick-sos-confirm-save">
                  Save record
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={() => setConfirming(true)}
              isLoading={isSubmitting}
              disabled={isSubmitting || !currentLocation}
            >
              {isSubmitting ? 'Saving…' : 'Save incident record'}
            </Button>
          )}

          {incident && sentFix && (
            <p className="mt-2 text-xs text-slate-600" data-testid="quick-sos-sent-fix">
              {sentFix.detail}
              {sentFix.warning && (
                <span className="mt-1 block font-medium text-amber-800" role="status">
                  {sentFix.warning}
                </span>
              )}
            </p>
          )}
          {!incident && currentLocation && <p className="mt-2 text-xs text-slate-600">{SOS_LOCATION_SENT_NOTE}</p>}
          {recordError && (
            <Notice tone="critical" className="mt-3" data-testid="sos-record-failed">
              {recordError}
              {recordNeedsSignIn && (
                <Link href={loginHrefFor('/sos')} className="mt-2 block font-semibold underline" data-testid="sos-sign-in">
                  Sign in to save a record
                </Link>
              )}
            </Notice>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
            Close
          </Button>
        </div>
      </Dialog>
    </>
  );
}
