'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, FileText, LocateFixed, MapPin, PhoneCall } from 'lucide-react';
import type { EmergencyHelplineEntry, SosIncidentResponse } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { loginHrefFor } from '@/lib/auth-routes';
import { Button, buttonClasses } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import { useGeolocationPermission } from '@/lib/use-geolocation-permission';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_FIX_UPDATE_HINT,
  SOS_LOCATION_REQUIRED,
  SOS_LOCATION_SENT_NOTE,
  SOS_RECORD_CONFIRM_BODY,
  SOS_RECORD_CONFIRM_TITLE,
  SOS_RECORD_EXPLAINER,
  SOS_RECORD_TITLE,
  type DeviceLocationFix,
  describeGeoPermission,
  describeLocationFix,
  describeRecordedIncident,
  describeRecordedLocation,
  describeSosRecordFailure,
  deviceFixFromPosition,
  formatCoordinatesForSharing,
} from '@/lib/emergency';

/**
 * Emergency help (DOCS/PAGES.md §6.6, DEC-070). Public: emergency numbers are never behind a sign-in.
 *
 * Order of importance: (1) call a national helpline — the only action here that reaches a person; (2) the device
 * location, shared only on request, with its accuracy and age and a way to copy or open it for a helpline
 * operator; (3) optionally save an incident record (`POST /sos`, signed in). The backend keeps that record
 * temporarily and notifies nobody (dispatch NOT_CONNECTED), so it is secondary, confirmed, and never called an
 * alert. No dispatch, responder, ETA or safety advice is shown.
 */

export default function SosPage() {
  const { user } = useAuth();
  return <EmergencyHelp key={user?.id ?? 'guest'} signedIn={Boolean(user)} />;
}

function EmergencyHelp({ signedIn }: { signedIn: boolean }) {
  const permission = useGeolocationPermission();

  // A real device fix only; null until the device provides one. No default or trip-origin coordinates.
  const [locationFix, setLocationFix] = useState<DeviceLocationFix | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  // Clock for the fix age, refreshed while the page is open.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // No request on open: the browser prompt appears only after the traveler taps "Share my location".
  const requestDeviceLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('This browser cannot share a location. Call a helpline and describe where you are.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    setCopyState('idle');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = deviceFixFromPosition(pos);
        if (fix) {
          setLocationFix(fix);
          setNowMs(Date.now());
        } else {
          setLocationError('The device reported an invalid location. Try again, or call a helpline.');
        }
        setIsLocating(false);
      },
      (err) => {
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Allow it in your browser settings and try again, or call a helpline.'
            : 'The device could not determine its location. Try again, or call a helpline.'
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  const fixDescription = describeLocationFix(locationFix, nowMs);
  const shareText = locationFix ? formatCoordinatesForSharing(locationFix.latitude, locationFix.longitude) : null;

  const copyCoordinates = async () => {
    if (!shareText) return;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  // Helplines from the backend; the same national numbers are shown if it is unreachable.
  const [helplines, setHelplines] = useState<EmergencyHelplineEntry[]>(NATIONAL_HELPLINES_FALLBACK);
  useEffect(() => {
    apiClient<EmergencyHelplineEntry[]>('/sos/helplines')
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setHelplines(res);
      })
      .catch(() => {
        // Keep the national numbers already shown.
      });
  }, []);

  // Show the coordinates the backend saved after confirmation.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recordedIncident, setRecordedIncident] = useState<SosIncidentResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNeedsSignIn, setSubmitNeedsSignIn] = useState(false);

  const askToRecord = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitNeedsSignIn(false);
    if (!locationFix) {
      setSubmitError(SOS_LOCATION_REQUIRED);
      return;
    }
    setConfirmOpen(true);
  };

  const handleRecordSos = async () => {
    if (!locationFix || isSubmitting) return;
    setConfirmOpen(false);
    setIsSubmitting(true);
    try {
      const incident = await apiClient<SosIncidentResponse>('/sos', {
        method: 'POST',
        body: JSON.stringify({
          latitude: locationFix.latitude,
          longitude: locationFix.longitude,
        }),
      });
      setRecordedIncident(incident);
    } catch (err) {
      // No incident ID or lifecycle is invented when saving fails. A guest is offered sign-in (R1-F).
      const failure = describeSosRecordFailure(err);
      setRecordedIncident(null);
      setSubmitError(failure.message);
      setSubmitNeedsSignIn(failure.needsSignIn);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Emergency help"
        title="Get help now"
        description={<span data-testid="sos-dispatch-not-connected">{SOS_DISPATCH_NOT_CONNECTED}</span>}
        actions={
          <a href="tel:112" className={buttonClasses({ variant: 'danger', size: 'lg', className: 'w-full sm:w-auto' })}>
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>Call 112</span>
          </a>
        }
      />

      {/* 1. Helplines: the floating Copilot button never covers these (data-avoid-floating). */}
      <section aria-labelledby="helplines-heading" data-avoid-floating="">
        <h2 id="helplines-heading" className="font-display text-xl font-semibold text-slate-900">
          National emergency numbers (India)
        </h2>
        <p className="mt-1 text-sm text-slate-700">Tap a number to call it from this device.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {helplines.map((h) => (
            <li key={h.number}>
              <a
                href={`tel:${h.number}`}
                className={cn(
                  'flex h-full min-h-[88px] items-center justify-between gap-3 rounded-card border bg-surface p-4 transition-colors duration-micro ease-standard',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-crimson-600 focus-visible:ring-offset-2',
                  h.number === '112' ? 'border-crimson-600/40 hover:bg-crimson-50' : 'border-slate-200 hover:border-slate-300 hover:bg-surface-subtle'
                )}
              >
                <span className="min-w-0">
                  <span className={cn('block font-mono text-display-3 font-medium tabular-nums', h.number === '112' ? 'text-crimson-700' : 'text-slate-900')}>
                    {h.number}
                  </span>
                  <span className="mt-0.5 block text-sm font-medium text-slate-900">{h.name}</span>
                  <span className="block text-xs text-slate-600">{h.description}</span>
                </span>
                <PhoneCall className={cn('h-5 w-5 shrink-0', h.number === '112' ? 'text-crimson-600' : 'text-slate-400')} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 2. Location: shared only on request; shown only from a real fix. */}
        <section aria-labelledby="location-heading" className="min-w-0 rounded-card border border-slate-200 bg-surface p-6" data-testid="sos-location">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="location-heading" className="flex items-center gap-2 font-display text-xl font-semibold text-slate-900">
                <MapPin className="h-5 w-5 text-slate-400" aria-hidden="true" />
                Your location
              </h2>
              <p className="mt-1 text-sm text-slate-700">Read it out or paste it when you call a helpline.</p>
            </div>
            <Button
              variant="secondary"
              onClick={requestDeviceLocation}
              disabled={isLocating || permission === 'unsupported'}
              data-testid="sos-share-location"
            >
              <LocateFixed className={cn('h-4 w-4', isLocating && 'motion-safe:animate-spin')} aria-hidden="true" />
              {isLocating ? 'Getting location…' : locationFix ? 'Update location' : 'Share my location'}
            </Button>
          </div>

          <p className="mt-4 text-xs text-slate-600" data-testid="sos-permission" data-permission={permission}>
            {describeGeoPermission(permission)}
          </p>

          <div className="mt-3" aria-live="polite">
            {locationFix && shareText ? (
              <div data-testid="sos-location-known">
                <p className="font-mono text-xl font-medium tabular-nums text-slate-900">{shareText}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-700" data-testid="sos-location-detail">
                  <StatusBadge kind="sourced" label="Device location" />
                  {fixDescription.detail}
                </p>
                {fixDescription.warning && (
                  <p className="mt-2 text-sm font-medium text-amber-800" role="status" data-testid="sos-location-warning">
                    {fixDescription.warning}
                    {fixDescription.state === 'STALE' && ` ${SOS_FIX_UPDATE_HINT}`}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void copyCoordinates()}>
                    {copyState === 'copied' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                    {copyState === 'copied' ? 'Copied' : 'Copy coordinates'}
                  </Button>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${locationFix.latitude}&mlon=${locationFix.longitude}#map=17/${locationFix.latitude}/${locationFix.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Open on OpenStreetMap
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </div>
                {copyState === 'failed' && (
                  <p className="mt-2 text-sm text-slate-700" role="status">
                    Could not copy automatically. Select the coordinates above and copy them.
                  </p>
                )}
              </div>
            ) : (
              <div
                className="rounded-control border border-dashed border-slate-300 bg-surface-subtle p-4 text-sm text-slate-700"
                data-testid="sos-location-unknown"
                role={locationError ? 'alert' : undefined}
              >
                {locationError ??
                  (isLocating ? 'Getting your location…' : 'Location not shared. Nothing is shown until your device provides it. You can call a helpline without it.')}
              </div>
            )}
          </div>
        </section>

        {/* 3. Incident record: secondary, confirmed, and explicit that nobody is notified. */}
        <section aria-labelledby="record-heading" className="min-w-0 rounded-card border border-slate-200 bg-surface p-6" data-testid="sos-record">
          <h2 id="record-heading" className="flex items-center gap-2 font-display text-xl font-semibold text-slate-900">
            <FileText className="h-5 w-5 text-slate-400" aria-hidden="true" />
            {SOS_RECORD_TITLE}
          </h2>
          <p className="mt-1 text-sm text-slate-700" data-testid="sos-record-explainer">
            {SOS_RECORD_EXPLAINER}
          </p>

          {recordedIncident ? (
            <Notice tone="warning" title={describeRecordedIncident(recordedIncident).title} className="mt-5" data-testid="sos-recorded-incident">
              <p>{describeRecordedIncident(recordedIncident).body}</p>
              <p className="mt-1 text-xs" data-testid="sos-recorded-location">
                {describeRecordedLocation(recordedIncident)}
              </p>
            </Notice>
          ) : !signedIn ? (
            <div className="mt-5 flex flex-wrap items-center gap-3" data-testid="sos-record-sign-in">
              <p className="text-sm text-slate-700">Saving a record needs an account.</p>
              <Link href={loginHrefFor('/sos')} className={buttonClasses({ variant: 'secondary', size: 'sm' })} data-testid="sos-sign-in">
                Sign in to save a record
              </Link>
            </div>
          ) : (
            <form onSubmit={askToRecord} className="mt-5 space-y-4">
              {locationFix && <p className="text-xs text-slate-600">{SOS_LOCATION_SENT_NOTE}</p>}
              <Button type="submit" variant="secondary" isLoading={isSubmitting} disabled={isSubmitting} className="w-full sm:w-auto">
                {isSubmitting ? 'Saving…' : 'Save incident record'}
              </Button>
              {!locationFix && <p className="text-xs text-slate-600">Share your location first; the record needs it.</p>}
            </form>
          )}

          {submitError && (
            <Notice tone="critical" className="mt-4" data-testid="sos-record-failed">
              {submitError}
              {submitNeedsSignIn && (
                <Link href={loginHrefFor('/sos')} className="mt-2 block font-semibold underline">
                  Sign in to save a record
                </Link>
              )}
            </Notice>
          )}
        </section>
      </div>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} aria-labelledby="sos-confirm-title" className="max-w-md rounded-panel bg-surface p-6">
        <h2 id="sos-confirm-title" className="font-display text-xl font-semibold text-slate-900">
          {SOS_RECORD_CONFIRM_TITLE}
        </h2>
        <p className="mt-2 text-sm text-slate-700">{SOS_RECORD_CONFIRM_BODY}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void handleRecordSos()} data-testid="sos-confirm-save">
            Save record
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
