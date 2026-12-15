'use client';

import React, { Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowRight, Compass, History, RefreshCw } from 'lucide-react';
import type { TripDto } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Select } from '@/components/ui/field';
import { LoadingState } from '@/components/ui/loading-state';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { cn } from '@/lib/utils';
import { formatDurationMinutes, formatRecordedDate } from '@/lib/dashboard';
import {
  TRIP_GROUPS,
  TRIPS_EMPTY_BODY,
  TRIPS_EMPTY_TITLE,
  TRIPS_FILTER_EMPTY,
  parseTripGroup,
  parseTripSort,
  tripGroupCounts,
  tripHistoryRows,
  type TripGroup,
  type TripHistoryRow,
  type TripSort,
} from '@/lib/trip-history';

/**
 * My Trips (DOCS/PAGES.md §5.6, DEC-069): `GET /trips` for the signed-in account. Filter and order live in the
 * URL (`?status=`, `?sort=`) so they survive reload and the back button. Unknown metrics are not shown.
 */
export function TripHistory() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <Suspense fallback={<LoadingState label="Loading your trips…" className="min-h-[40vh]" />}>
        <TripHistoryContent />
      </Suspense>
    </div>
  );
}

function TripHistoryContent() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const group = parseTripGroup(searchParams.get('status'));
  const sort = parseTripSort(searchParams.get('sort'));

  const pageSize = 25;
  const tripsQuery = useInfiniteQuery({
    queryKey: ['account', userId, 'trip-history'],
    queryFn: ({ pageParam, signal }) => apiClient<TripDto[]>(`/trips?limit=${pageSize}&offset=${pageParam}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, offset) => lastPage.length === pageSize && offset + pageSize <= 100_000
      ? offset + pageSize : undefined,
    enabled: userId !== null,
  });

  const setParam = (key: 'status' | 'sort', value: string, fallback: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value === fallback) params.delete(key);
    else params.set(key, value);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const trips = [...new Map((tripsQuery.data?.pages.flat() ?? []).map((trip) => [trip.id, trip])).values()];
  const counts = tripGroupCounts(trips);
  const rows = tripHistoryRows(trips, group, sort);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Travel journal"
        title="My trips"
        description="Journeys started from your plans and trips recorded on your account."
        actions={
          <>
            <Button variant="secondary" onClick={() => void tripsQuery.refetch()} disabled={tripsQuery.isFetching || userId === null}>
              <RefreshCw className={tripsQuery.isFetching ? 'h-4 w-4 motion-safe:animate-spin' : 'h-4 w-4'} aria-hidden="true" />
              {tripsQuery.isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
            <ButtonLink href="/trips/plan" variant="primary">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Plan a trip
            </ButtonLink>
          </>
        }
      />

      {tripsQuery.isPending && <LoadingState label="Loading your trips…" className="min-h-[30vh]" />}

      {tripsQuery.isError && trips.length === 0 && <AccountLoadError error={tripsQuery.error} onRetry={() => void tripsQuery.refetch()} subject="Your trips" />}

      {tripsQuery.isSuccess && trips.length === 0 && (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title={TRIPS_EMPTY_TITLE}
          description={TRIPS_EMPTY_BODY}
          data-testid="trips-empty"
          actions={
            <ButtonLink href="/trips/plan" variant="primary">
              Plan a trip
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
          }
        />
      )}

      {trips.length > 0 && (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
              {TRIP_GROUPS.map((g) => {
                const active = g.value === group;
                return (
                  <button
                    key={g.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setParam('status', g.value, 'ALL')}
                    className={cn(
                      'inline-flex min-h-[40px] items-center gap-2 rounded-pill border px-4 text-sm font-medium transition-colors duration-micro ease-standard',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
                      active ? 'border-azure-600 bg-azure-50 text-azure-800' : 'border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:text-slate-900'
                    )}
                  >
                    {g.label}
                    <span className="font-mono text-xs tabular-nums text-slate-500">{counts[g.value as TripGroup]}</span>
                  </button>
                );
              })}
            </div>
            <Field label="Order" className="w-full sm:w-48">
              {(control) => (
                <Select {...control} value={sort} onChange={(e) => setParam('sort', e.target.value as TripSort, 'NEWEST')}>
                  <option value="NEWEST">Newest first</option>
                  <option value="OLDEST">Oldest first</option>
                </Select>
              )}
            </Field>
          </div>

          <p className="sr-only" aria-live="polite">
            {rows.length} {rows.length === 1 ? 'trip' : 'trips'} shown
          </p>

          {rows.length === 0 ? (
            <EmptyState
              title={TRIPS_FILTER_EMPTY}
              description={tripsQuery.hasNextPage ? 'Load more trips or choose another status.' : 'Choose another status to see the rest of your trips.'}
              data-testid="trips-filter-empty"
              actions={
                <Button variant="secondary" onClick={() => setParam('status', 'ALL', 'ALL')}>
                  Show all trips
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3" data-testid="trips-list">
              {rows.map((row) => (
                <li key={row.id}>
                  <TripItem row={row} />
                </li>
              ))}
            </ul>
          )}
          {tripsQuery.isFetchNextPageError && <AccountLoadError error={tripsQuery.error}
            onRetry={() => void tripsQuery.fetchNextPage()} subject="More trips" />}
          {tripsQuery.hasNextPage && (
            <Button variant="secondary" isLoading={tripsQuery.isFetchingNextPage} onClick={() => void tripsQuery.fetchNextPage()}>
              Load more trips
            </Button>
          )}
        </>
      )}
    </div>
  );
}

const formatMeasurement = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function TripItem({ row, detailLink = true }: { row: TripHistoryRow; detailLink?: boolean }) {
  const metrics: { label: string; value: string }[] = [];
  if (row.distanceKm !== null) metrics.push({ label: 'Distance', value: `${formatMeasurement.format(row.distanceKm)} km` });
  if (row.durationMinutes !== null) metrics.push({ label: 'Duration', value: formatDurationMinutes(row.durationMinutes) });
  if (row.energyUsedKwh !== null) metrics.push({ label: 'Energy used', value: `${formatMeasurement.format(row.energyUsedKwh)} kWh` });
  if (row.avgSpeedKmh !== null) metrics.push({ label: 'Average speed', value: `${formatMeasurement.format(row.avgSpeedKmh)} km/h` });

  const dates: { label: string; iso: string }[] = [];
  if (row.startedAt) dates.push({ label: 'Started', iso: row.startedAt });
  if (row.endedAt) dates.push({ label: row.status === 'CANCELLED' ? 'Cancelled' : 'Ended', iso: row.endedAt });

  return (
    <article className="rounded-card border border-slate-200 bg-surface p-5 sm:p-6" data-testid="trip-item" data-status={row.status}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words font-display text-lg font-semibold text-slate-900">
            {row.from}
            <span className="px-1.5 text-slate-400" aria-hidden="true">→</span>
            <span className="sr-only"> to </span>
            {row.to}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            <time dateTime={row.createdAt}>{formatRecordedDate(row.createdAt) || 'Date unknown'}</time>
            {row.vehicle && <> · {row.vehicle}</>}
            {dates.map((d) => (
              <React.Fragment key={d.label}>
                {' · '}
                {d.label} <time dateTime={d.iso}>{formatRecordedDate(d.iso)}</time>
              </React.Fragment>
            ))}
          </p>
        </div>
        <Badge tone={row.statusTone} className="self-start">
          {row.statusLabel}
        </Badge>
      </div>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        {metrics.length > 0 ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap">
            {metrics.map((m) => (
              <div key={m.label}>
                <dt className="text-xs font-medium text-slate-500">{m.label}</dt>
                <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">{m.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-slate-500">No distance or time recorded for this trip.</p>
        )}
        <div className="flex flex-wrap gap-2">
        {detailLink && <ButtonLink href={`/trips/${encodeURIComponent(row.id)}/summary`} variant="secondary" size="sm">View details</ButtonLink>}
        {row.liveHref && row.liveActionLabel && (
          <ButtonLink href={row.liveHref} variant={row.status === 'PLANNED' ? 'secondary' : 'primary'} size="sm" className="shrink-0 self-start sm:self-auto">
            {row.liveActionLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        )}
        </div>
      </div>
    </article>
  );
}
