'use client';

import React from 'react';
import Image from 'next/image';
import coast from '@/assets/drives/coast.webp';
import { ArrowRight, Clock, Compass, Radio, Zap } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  DASHBOARD_NO_JOURNEY,
  DASHBOARD_NO_JOURNEY_BODY,
  DASHBOARD_PLAN_EXPIRED,
  formatDistanceKm,
  storedTripDetailsHref,
  type LastPlannedTrip,
  type StoredSessionStatus,
} from '@/lib/dashboard';
import { wizardPrefillHref } from '@/lib/place-selection';
import { eligibleLiveTripHref } from '@/lib/trip-navigation';

/**
 * "Continue your journey" (DESIGN.md §11): the trip last planned in this browser, with only the facts that plan
 * stored. Links exist only for a real stored trip id (lib/trip-navigation.ts). Trips are not stored on the
 * account yet, so the card says where the trip comes from.
 */
export function JourneyCard({
  trip,
  session,
  className,
}: {
  trip: LastPlannedTrip | null;
  /** Whether the stored plan's session still exists (lib/dashboard.ts storedSessionStatus). */
  session: StoredSessionStatus;
  className?: string;
}) {
  // Links only to a plan the backend still holds (or could not be checked); none while checking or expired.
  const linksAllowed = session === 'AVAILABLE' || session === 'UNKNOWN';
  const detailsHref = linksAllowed ? storedTripDetailsHref(trip) : null;
  // Live view only for a session the backend confirmed (same rule as the header, DEC-064).
  const liveHref = eligibleLiveTripHref(trip, session);
  const expired = session === 'EXPIRED';

  return (
    <section
      aria-labelledby="journey-heading"
      className={cn(
        'journey-glass relative isolate overflow-hidden rounded-panel border border-slate-200/80 p-6 shadow-overlay sm:p-8',
        className
      )}
      data-testid="dashboard-journey"
    >
      {trip ? <ContourLines /> : <div className="relative -mx-6 -mt-6 mb-6 h-36 overflow-hidden sm:-mx-8 sm:-mt-8"><Image fill alt="" sizes="(min-width: 960px) 60vw, 100vw" src={coast} className="object-cover object-[65%_58%]" /></div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="journey-heading" className="text-xs font-semibold uppercase tracking-[0.08em] text-azure-700">
          Continue your journey
        </p>
        {trip && <Badge tone="neutral">Planned in this browser</Badge>}
      </div>

      {trip ? (
        <>
          <div className="mt-6 flex items-stretch gap-4">
            <RouteGlyph />
            <div className="min-w-0 space-y-3">
              <h2 className="font-display text-display-3 font-semibold text-slate-900">
                <span className="sr-only">From </span>
                <span className="block truncate">{trip.originName}</span>
                <span className="sr-only"> to </span>
                <span className="block truncate text-slate-700">{trip.destinationName}</span>
              </h2>
            </div>
          </div>

          {trip.totalDistanceKm !== undefined && (
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-slate-200 pt-5">
              <div>
                <dt className="text-xs font-medium text-slate-500">Route distance</dt>
                <dd className="mt-0.5 font-mono text-xl font-medium tabular-nums text-slate-900">
                  {formatDistanceKm(trip.totalDistanceKm)}
                </dd>
              </div>
              <div className="self-end text-xs text-slate-500">From the route provider, when you planned it</div>
            </dl>
          )}

          {expired && (
            <p className="mt-6 flex items-start gap-2 text-sm text-slate-700" role="status" data-testid="dashboard-plan-expired">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              {DASHBOARD_PLAN_EXPIRED}
            </p>
          )}
          {session === 'CHECKING' && (
            <p className="mt-6 text-sm text-slate-500" role="status">
              Checking this plan…
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {expired && (
              <ButtonLink href={wizardPrefillHref(trip.originName, trip.destinationName)} variant="primary">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Plan this trip again
              </ButtonLink>
            )}
            {detailsHref && (
              <ButtonLink href={detailsHref} variant="primary">
                View trip
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
            )}
            {liveHref && (
              <ButtonLink href={liveHref} variant="secondary">
                <Radio className="h-4 w-4 text-cyan-700" aria-hidden="true" />
                Open live trip
              </ButtonLink>
            )}
            {!detailsHref && !expired && session !== 'CHECKING' && (
              <ButtonLink href="/trips/plan" variant="secondary">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Plan a new trip
              </ButtonLink>
            )}
          </div>
        </>
      ) : (
        <div className="mt-6 max-w-md" role="status">
          <h2 className="font-display text-display-3 font-semibold text-slate-900">{DASHBOARD_NO_JOURNEY}</h2>
          <p className="mt-2 text-sm text-slate-700">{DASHBOARD_NO_JOURNEY_BODY}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/trips/plan" variant="primary">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Plan a trip
            </ButtonLink>
            <ButtonLink href="/stations" variant="secondary">
              <Zap className="h-4 w-4" aria-hidden="true" />
              Find charging stations
            </ButtonLink>
          </div>
        </div>
      )}
    </section>
  );
}

/** Origin and destination joined by the route line (azure = route, DESIGN.md §3.2). Decorative. */
function RouteGlyph() {
  return (
    <div className="flex w-3 shrink-0 flex-col items-center py-2" aria-hidden="true">
      <span className="h-3 w-3 rounded-pill border-2 border-azure-600 bg-surface" />
      <span className="my-1 w-0.5 flex-1 rounded-pill bg-azure-500" />
      <span className="h-3 w-3 rounded-pill bg-azure-600" />
    </div>
  );
}

/** The atlas motif: faint static contour lines in the card corner. Decorative, no motion. */
function ContourLines() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-28 -right-20 -z-10 h-80 w-80 text-azure-100"
      viewBox="0 0 200 200"
      fill="none"
    >
      {[90, 72, 56, 40, 26].map((r) => (
        <ellipse key={r} cx="110" cy="90" rx={r} ry={r * 0.78} stroke="currentColor" strokeWidth="1.25" transform="rotate(-18 110 90)" />
      ))}
    </svg>
  );
}
