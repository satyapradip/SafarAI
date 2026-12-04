import type { LiveTripDto, TripTransitionTarget } from '@safarai/types';
import { LIVE_LOCATION_MAX_ACCURACY_M, LIVE_LOCATION_MIN_INTERVAL_MS } from '@safarai/types';
import { ApiError } from './api-client';

/**
 * Live Trip truth states (R0 containment). No vehicle telemetry source is integrated, so battery level,
 * range, power draw and regeneration are never displayed or estimated on the Live Trip screen.
 */
export const LIVE_TELEMETRY_NOT_CONNECTED = 'Live vehicle telemetry is not connected.';

/**
 * Formats the routing provider's planned total duration. It is not a live ETA: the device position is
 * not matched to the route, so remaining time is unknown. Missing or invalid input → '—'.
 */
export function formatPlannedDuration(totalMinutes: number | null | undefined): string {
  if (typeof totalMinutes !== 'number' || !Number.isFinite(totalMinutes) || totalMinutes <= 0) return '—';
  const minutes = Math.round(totalMinutes);
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }
  return `${minutes} mins`;
}

/**
 * Converts a device-reported speed (m/s, from the Geolocation API) to km/h. Returns null when the device
 * reports no speed: speed is never derived from position deltas, modelled or assumed.
 */
export function speedFromDevice(metersPerSecond: number | null | undefined): number | null {
  if (typeof metersPerSecond !== 'number' || !Number.isFinite(metersPerSecond) || metersPerSecond < 0) return null;
  return Math.round(metersPerSecond * 3.6);
}

// ---------------- Live Trip lifecycle view model (Phase 8, DEC-068) ----------------

/** Live battery is never shown as a number: there is no vehicle telemetry source. */
export const LIVE_BATTERY_UNKNOWN = 'Live battery level is unknown: SafarAI is not connected to your vehicle.';
export const STRAIGHT_LINE_NOTE = 'Straight-line distance from your last known location, not the distance by road.';
export const MAP_UNAVAILABLE_TEXT =
  'The map is not available here: Ola Maps tiles are not integrated yet. Your trip, location and controls still work.';
export const TURN_BY_TURN_UNAVAILABLE =
  'Turn-by-turn guidance is not available: your position is not matched to the route. Use your navigation app.';
export const PAUSE_TO_CANCEL_HINT = 'To cancel a trip in progress, pause it first.';

export interface LiveTripAction {
  to: TripTransitionTarget;
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
  /** End and cancel ask for confirmation first. */
  confirm: { title: string; body: string; confirmLabel: string } | null;
}

/** The buttons for a trip: only transitions the server says it would accept, in a stable order. */
export function liveTripActions(trip: Pick<LiveTripDto, 'status' | 'allowedTransitions'>): LiveTripAction[] {
  const allowed = new Set(trip.allowedTransitions);
  const actions: LiveTripAction[] = [];
  if (allowed.has('ACTIVE')) {
    actions.push({ to: 'ACTIVE', label: trip.status === 'PAUSED' ? 'Resume trip' : 'Start trip', variant: 'primary', confirm: null });
  }
  if (allowed.has('PAUSED')) actions.push({ to: 'PAUSED', label: 'Pause trip', variant: 'secondary', confirm: null });
  if (allowed.has('COMPLETED')) {
    actions.push({
      to: 'COMPLETED',
      label: 'End trip',
      variant: 'primary',
      confirm: {
        title: 'End this trip?',
        body: 'The trip is marked finished and your stored location is deleted. This cannot be undone.',
        confirmLabel: 'End trip',
      },
    });
  }
  if (allowed.has('CANCELLED')) {
    actions.push({
      to: 'CANCELLED',
      label: 'Cancel trip',
      variant: 'danger',
      confirm: {
        title: 'Cancel this trip?',
        body: 'The trip is marked cancelled and your stored location is deleted. This cannot be undone.',
        confirmLabel: 'Cancel trip',
      },
    });
  }
  return actions;
}

export const LIVE_STATUS_TEXT: Readonly<Record<LiveTripDto['status'], string>> = {
  DRAFT: 'Draft',
  PLANNING: 'Planning',
  PLANNED: 'Ready to start',
  ACTIVE: 'In progress',
  PAUSED: 'Paused',
  COMPLETED: 'Finished',
  CANCELLED: 'Cancelled',
};

/** "just now", "45 s ago", "3 min ago", "2 h ago"; '' for an unparseable time. */
export function formatAge(iso: string, nowMs: number): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((nowMs - t) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}

/** Why a device fix is not sent: unusable fixes are never posted. */
export type FixSkipReason = 'INVALID' | 'IMPRECISE' | 'TOO_SOON' | 'NOT_NEWER';

/**
 * Whether to post this fix now: valid coordinates and time, a real accuracy within the server limit, newer than
 * the last fix sent, and at least the server's 5 s interval since the last post. The server re-checks all of it.
 */
export function fixSendDecision(
  fix: { latitude: number; longitude: number; accuracyM: number | null; timestamp: number | null },
  last: { sentAtMs: number; fixTimestamp: number } | null,
  nowMs: number
): { send: true } | { send: false; reason: FixSkipReason } {
  const timestamp = fix.timestamp;
  const valid =
    Number.isFinite(fix.latitude) &&
    Number.isFinite(fix.longitude) &&
    Math.abs(fix.latitude) <= 90 &&
    Math.abs(fix.longitude) <= 180 &&
    timestamp !== null &&
    Number.isFinite(timestamp);
  if (!valid || timestamp === null) return { send: false, reason: 'INVALID' };
  if (fix.accuracyM === null || !(fix.accuracyM > 0) || fix.accuracyM > LIVE_LOCATION_MAX_ACCURACY_M) {
    return { send: false, reason: 'IMPRECISE' };
  }
  if (last && timestamp <= last.fixTimestamp) return { send: false, reason: 'NOT_NEWER' };
  if (last && nowMs - last.sentAtMs < LIVE_LOCATION_MIN_INTERVAL_MS) return { send: false, reason: 'TOO_SOON' };
  return { send: true };
}

/** Plain-language text for a Live Trip API failure, keyed by the backend's codes. */
export function liveTripErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  switch (error.code) {
    case 'STALE_STATE_VERSION':
      return 'This trip was changed elsewhere (another tab or device). The latest state has been loaded; try again if needed.';
    case 'INVALID_TRIP_TRANSITION':
      return 'That action is no longer possible for this trip. The latest state has been loaded.';
    case 'ACTIVE_TRIP_EXISTS':
      return 'You already have a trip in progress. End or cancel it before starting another.';
    case 'PLAN_ALREADY_STARTED':
      return 'This trip plan was already started from another account.';
    case 'TRIP_NOT_ACTIVE':
      return 'Location is shared only while the trip is in progress.';
    case 'STALE_LOCATION':
      return 'Your device reported an old position, so it was not used.';
    case 'LOCATION_IN_FUTURE':
      return 'Your device clock looks wrong, so its position was not used. Check the date and time settings.';
    case 'RATE_LIMITED':
      return 'Too many requests. Wait a moment and try again.';
    case 'NOT_FOUND':
      return 'This trip could not be found on your account.';
    case 'UNAUTHORIZED':
    case 'SESSION_EXPIRED':
      return 'Your session has ended. Sign in again to continue this trip.';
    case 'TRIPS_UNAVAILABLE':
      return 'Trip data is temporarily unavailable. Try again shortly.';
    default:
      return error.message || 'Something went wrong. Try again.';
  }
}

/** The `activeTripId` a 409 ACTIVE_TRIP_EXISTS carries (the caller's own trip), if any. */
export function activeTripIdFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== 'ACTIVE_TRIP_EXISTS') return null;
  const id = (error.details as { activeTripId?: unknown } | undefined)?.activeTripId;
  return typeof id === 'string' ? id : null;
}

export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';

export const LOCATION_PERMISSION_TEXT: Readonly<Record<LocationPermission, string>> = {
  granted: 'Location permission: allowed',
  prompt: 'Location permission: not yet asked',
  denied: 'Location permission: blocked. Allow it in your browser settings to share your position.',
  unsupported: 'This browser cannot share your location.',
  unknown: 'Location permission: unknown',
};

/**
 * Reconciles a fetched trip with the cached one. `stateVersion` only increases on the server, so a response with
 * a lower version than the cache is a stale read that started before a newer transition (for example a reload
 * racing a transition response) and is ignored. Same or newer version: the server's state wins.
 */
export function preferNewerLiveTrip(held: LiveTripDto | undefined, fresh: LiveTripDto): LiveTripDto {
  return held && held.id === fresh.id && held.stateVersion > fresh.stateVersion ? held : fresh;
}
