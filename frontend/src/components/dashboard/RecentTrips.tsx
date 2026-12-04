'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, History } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  DASHBOARD_LOAD_FAILED,
  DASHBOARD_NO_TRIPS,
  DASHBOARD_NO_TRIPS_BODY,
  formatDistanceKm,
  formatDurationMinutes,
  formatRecordedDate,
  type RecentTripRow,
  type SectionState,
} from '@/lib/dashboard';

/**
 * Trips recorded on the account (GET /trips), newest first. A finished log has no trip page (`GET /trips/:id`
 * serves plans only, DEC-045); a planned, active or paused journey links to its live page (DEC-068). Unknown
 * figures are null and shown as not recorded. Cost, savings and CO₂ fields are never shown.
 */
export function RecentTrips({ state, rows, total, onRetry }: { state: SectionState; rows: RecentTripRow[]; total: number; onRetry: () => void }) {
  return (
    <section
      aria-labelledby="recent-trips-heading"
      aria-busy={state === 'loading'}
      className="rounded-card border border-slate-200 bg-surface"
      data-testid="dashboard-recent-trips"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 px-6 py-5">
        <div>
          <h2 id="recent-trips-heading" className="font-display text-lg font-semibold text-slate-900">
            Recent trips
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">Recorded on your account</p>
        </div>
        {state === 'ready' && (
          <p className="flex items-center gap-3 text-sm text-slate-500">
            {total > rows.length && <span>Latest {rows.length} of {total}</span>}
            <Link
              href="/trips"
              className="inline-flex items-center gap-1 rounded-control font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              All trips
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </p>
        )}
      </div>

      {state === 'loading' && (
        <ul className="divide-y divide-slate-200" role="status" aria-label="Loading recent trips">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center justify-between gap-4 px-6 py-4">
              <div className="h-4 w-1/2 rounded-badge bg-slate-100" />
              <div className="h-4 w-16 rounded-badge bg-slate-100" />
            </li>
          ))}
        </ul>
      )}

      {state === 'error' && (
        <div className="flex flex-col items-start gap-3 px-6 py-6" role="alert">
          <StatusBadge kind="unavailable" />
          <p className="text-sm text-slate-700">Your trips {DASHBOARD_LOAD_FAILED}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}

      {state === 'empty' && (
        <div className="flex flex-col items-start gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between" role="status" data-testid="dashboard-no-trips">
          <div className="flex items-start gap-3">
            <History className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-900">{DASHBOARD_NO_TRIPS}</p>
              <p className="mt-1 max-w-lg text-sm text-slate-700">{DASHBOARD_NO_TRIPS_BODY}</p>
            </div>
          </div>
          <ButtonLink href="/trips/plan" variant="secondary" className="shrink-0">
            Plan a trip
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      )}

      {state === 'ready' && (
        <ul className="divide-y divide-slate-200">
          {rows.map((trip) => (
            <li key={trip.id} className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">
                  {trip.from}
                  <span className="px-1.5 text-slate-400" aria-hidden="true">→</span>
                  <span className="sr-only"> to </span>
                  {trip.to}
                </p>
                <p className="mt-0.5 truncate text-sm text-slate-500">
                  <time dateTime={trip.recordedAt}>{formatRecordedDate(trip.recordedAt)}</time>
                  {trip.vehicleModel && <> · {trip.vehicleModel}</>}
                  {trip.statusLabel && <> · <span className="font-medium text-slate-700">{trip.statusLabel}</span></>}
                </p>
                {trip.liveHref && (
                  <Link href={trip.liveHref} className="mt-1 inline-block text-sm font-medium text-azure-700 underline-offset-2 hover:underline">
                    Open live trip
                  </Link>
                )}
              </div>
              <dl className="flex shrink-0 gap-6 font-mono text-sm tabular-nums text-slate-900">
                <div className="sm:text-right">
                  <dt className="sr-only">Distance</dt>
                  <dd>{trip.distanceKm !== null ? formatDistanceKm(trip.distanceKm) : <span className="font-sans text-slate-500">Distance not recorded</span>}</dd>
                </div>
                {trip.durationMinutes !== null && (
                  <div className="sm:text-right">
                    <dt className="sr-only">Duration</dt>
                    <dd className="text-slate-700">{formatDurationMinutes(trip.durationMinutes)}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
