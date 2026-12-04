import type { TripDto, TripStatus } from '@safarai/types';

/**
 * My Trips (`/trips`, DOCS/PAGES.md §5.6, DEC-069). Data: `GET /trips` — the signed-in account's trips only
 * (the backend filters by the token's user), newest first, no pagination.
 *
 * Rows are either finished trip logs (`POST /trips`, COMPLETED) or journeys started from a plan
 * (`POST /trips/live`: PLANNED → ACTIVE ⇄ PAUSED → COMPLETED / CANCELLED). A DRAFT row can only be a log recorded
 * before migration 0002 gave trips a status (AUDIT/LIVE-TRIP-AUDIT.md §7), so it is labelled "Status not
 * recorded" rather than "Draft". Metrics are shown only when non-null and valid; cost, savings and CO₂ are
 * client-submitted claims and are never shown (DEC-063).
 */

export type TripGroup = 'ALL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TripSort = 'NEWEST' | 'OLDEST';

export const TRIP_GROUPS: readonly { value: TripGroup; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'IN_PROGRESS', label: 'Planned & active' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const GROUP_OF: Record<TripStatus, Exclude<TripGroup, 'ALL'> | null> = {
  DRAFT: null,
  PLANNING: 'IN_PROGRESS',
  PLANNED: 'IN_PROGRESS',
  ACTIVE: 'IN_PROGRESS',
  PAUSED: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

export type StatusTone = 'neutral' | 'info' | 'positive' | 'warning';

const STATUS_LABEL: Record<TripStatus, { label: string; tone: StatusTone }> = {
  DRAFT: { label: 'Status not recorded', tone: 'neutral' },
  PLANNING: { label: 'Planning', tone: 'neutral' },
  PLANNED: { label: 'Ready to start', tone: 'info' },
  ACTIVE: { label: 'In progress', tone: 'positive' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export interface TripHistoryRow {
  id: string;
  from: string;
  to: string;
  status: TripStatus;
  statusLabel: string;
  statusTone: StatusTone;
  group: Exclude<TripGroup, 'ALL'> | null;
  /** When the row was created (the log was recorded or the plan was started). */
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  vehicle: string | null;
  distanceKm: number | null;
  durationMinutes: number | null;
  energyUsedKwh: number | null;
  avgSpeedKmh: number | null;
  /** Live page for a journey that can still be started or continued. */
  liveHref: string | null;
  liveActionLabel: string | null;
}

const recordedMetric = (value: number | null): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const isoOrNull = (value: unknown): string | null =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;

const LIVE_ACTION: Partial<Record<TripStatus, string>> = {
  PLANNED: 'Start trip',
  ACTIVE: 'Open live trip',
  PAUSED: 'Resume trip',
};

export function tripHistoryRow(trip: TripDto): TripHistoryRow {
  const status = (trip.status in STATUS_LABEL ? trip.status : 'DRAFT') as TripStatus;
  const live = LIVE_ACTION[status] ?? null;
  return {
    id: trip.id,
    from: trip.startLocationName?.trim() || 'Unknown start',
    to: trip.endLocationName?.trim() || 'Unknown destination',
    status,
    statusLabel: STATUS_LABEL[status].label,
    statusTone: STATUS_LABEL[status].tone,
    group: GROUP_OF[status],
    createdAt: trip.createdAt,
    startedAt: isoOrNull(trip.startedAt),
    endedAt: isoOrNull(trip.endedAt),
    vehicle: trip.vehicleModel?.trim() || null,
    distanceKm: recordedMetric(trip.distanceKm),
    durationMinutes: recordedMetric(trip.durationMinutes) || null,
    energyUsedKwh: recordedMetric(trip.energyUsedKwh),
    avgSpeedKmh: recordedMetric(trip.avgSpeedKmh),
    liveHref: live ? `/trips/${encodeURIComponent(trip.id)}/live` : null,
    liveActionLabel: live,
  };
}

const createdTime = (row: TripHistoryRow) => {
  const t = Date.parse(row.createdAt);
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
};

/** Rows for a group in the chosen order; unparseable dates sort last either way, then by id for stability. */
export function tripHistoryRows(trips: readonly TripDto[] | null | undefined, group: TripGroup = 'ALL', sort: TripSort = 'NEWEST'): TripHistoryRow[] {
  const rows = (trips ?? []).map(tripHistoryRow).filter((row) => group === 'ALL' || row.group === group);
  return rows.sort((a, b) => {
    const ta = createdTime(a);
    const tb = createdTime(b);
    if (ta !== tb) {
      if (ta === Number.NEGATIVE_INFINITY) return 1;
      if (tb === Number.NEGATIVE_INFINITY) return -1;
      return sort === 'NEWEST' ? tb - ta : ta - tb;
    }
    return a.id.localeCompare(b.id);
  });
}

/** How many trips fall in each group (for the filter labels). */
export function tripGroupCounts(trips: readonly TripDto[] | null | undefined): Record<TripGroup, number> {
  const counts: Record<TripGroup, number> = { ALL: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
  for (const trip of trips ?? []) {
    counts.ALL += 1;
    const group = tripHistoryRow(trip).group;
    if (group) counts[group] += 1;
  }
  return counts;
}

export function parseTripGroup(value: string | null | undefined): TripGroup {
  return TRIP_GROUPS.some((g) => g.value === value) ? (value as TripGroup) : 'ALL';
}

export function parseTripSort(value: string | null | undefined): TripSort {
  return value === 'OLDEST' ? 'OLDEST' : 'NEWEST';
}

export const TRIPS_EMPTY_TITLE = 'No trips yet';
export const TRIPS_EMPTY_BODY =
  'Trips appear here when you start a journey from a trip plan. Planning on its own does not add a trip.';
export const TRIPS_FILTER_EMPTY = 'No trips match this filter.';
