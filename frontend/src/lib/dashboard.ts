import type { BatteryHealthResponse, TripDto, VehicleDto } from '@safarai/types';
import { plannerItineraryHref, realTripId } from './trip-navigation';

/**
 * Dashboard view models (DOCS/PAGES.md §5.4, DEC-063). Every figure comes from an account endpoint
 * (`GET /vehicles`, `GET /trips`, `GET /battery/vehicle/:id`) or from the trip last planned in this browser.
 * Nothing is shown as a zero, an average or a default when the source does not hold it.
 *
 * Deliberately never shown, although the API returns them:
 * - `currentSocPercent`, `preferredConnector`, `usableCapacityKwh`, `baseConsumptionKwhKm`, `odometerKm`: schema
 *   defaults (80 %, CCS2, 0, 0.150, 0) cannot be told apart from values a traveler entered (DEC-050), so the
 *   vehicle card shows only make, model, year and rated battery capacity.
 * - `costIncurred`, `iceCostBaseline`, `netFinancialSavings`, `co2SavedKg`: client-submitted claims with no
 *   recorded basis; savings and carbon figures are not shown anywhere on the dashboard.
 */

export const DASHBOARD_NO_TRIPS = 'No recorded trips yet.';
export const DASHBOARD_NO_TRIPS_BODY =
  'Trips appear here once they are recorded on your account. Planning a trip does not record one yet.';
export const DASHBOARD_NO_VEHICLE = 'No vehicle on your account';
export const DASHBOARD_NO_VEHICLE_BODY =
  'Vehicles cannot be added in SafarAI yet. Until one is on your account, plan with the vehicle details you enter for each trip.';
export const DASHBOARD_NO_JOURNEY = 'No journey in progress';
export const DASHBOARD_NO_JOURNEY_BODY =
  'Plan a trip to see the route, energy and charging checks for it here.';
export const DASHBOARD_LOAD_FAILED = 'could not be loaded. Nothing is shown in its place.';

/** The last trip planned in this browser, with only the facts that plan stored. */
export interface LastPlannedTrip {
  originName: string;
  destinationName: string;
  originCoords?: [number, number];
  destCoords?: [number, number];
  tripId?: string;
  /** Provider route distance stored with the plan; undefined when not stored. */
  totalDistanceKm?: number;
}

function coordPair(lat: unknown, lng: unknown): [number, number] | undefined {
  const a = Number(lat);
  const b = Number(lng);
  return lat != null && lng != null && Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
}

/**
 * Reads the stored last-planned trip. A trip without both names is not shown, and missing coordinates
 * or distance stay missing: no default location, name or distance is substituted.
 */
export function parseLastPlannedTrip(stored: string | null): LastPlannedTrip | null {
  if (!stored) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const originName = typeof parsed.originName === 'string' ? parsed.originName.trim() : '';
  const destRaw = parsed.destinationName ?? parsed.destName;
  const destinationName = typeof destRaw === 'string' ? destRaw.trim() : '';
  if (!originName || !destinationName) return null;

  const originCoords = Array.isArray(parsed.originCoords)
    ? coordPair(parsed.originCoords[0], parsed.originCoords[1])
    : coordPair(parsed.originLat, parsed.originLng);
  const destCoords = Array.isArray(parsed.destCoords)
    ? coordPair(parsed.destCoords[0], parsed.destCoords[1])
    : coordPair(parsed.destLat, parsed.destLng);

  const distance = Number(parsed.totalDistanceKm ?? parsed.distanceKm);
  const id = parsed.tripId ?? parsed.id;

  return {
    originName,
    destinationName,
    originCoords,
    destCoords,
    tripId: typeof id === 'string' && id.trim() ? id.trim() : undefined,
    totalDistanceKm: Number.isFinite(distance) && distance > 0 ? distance : undefined,
  };
}

/** The itinerary of the stored trip; null unless it has a real id and both stored endpoints. */
export function storedTripDetailsHref(trip: LastPlannedTrip | null): string | null {
  if (!trip?.originCoords || !trip.destCoords) return null;
  return plannerItineraryHref(
    realTripId(trip),
    { latitude: trip.originCoords[0], longitude: trip.originCoords[1], name: trip.originName },
    { latitude: trip.destCoords[0], longitude: trip.destCoords[1], name: trip.destinationName }
  );
}

export const DASHBOARD_PLAN_EXPIRED =
  'This plan is no longer available. Trip plans are kept for 24 hours, so open it again by planning the trip anew.';

/**
 * Whether the stored plan's trip-intent session still exists (GET /trips/intent/:id).
 * - NONE: the stored plan has no real session id (nothing to link).
 * - CHECKING: the request is in flight; links are not offered yet.
 * - AVAILABLE: the session answered.
 * - EXPIRED: the backend answered 404 (expired after 24 h, or another account's session).
 * - UNKNOWN: any other failure (offline, server error); links stay, the trip page reports its own error.
 */
export type StoredSessionStatus = 'NONE' | 'CHECKING' | 'AVAILABLE' | 'EXPIRED' | 'UNKNOWN';

export function storedSessionStatus(input: { hasSessionId: boolean; isPending: boolean; notFound: boolean; failed: boolean }): StoredSessionStatus {
  if (!input.hasSessionId) return 'NONE';
  if (input.notFound) return 'EXPIRED';
  if (input.failed) return 'UNKNOWN';
  return input.isPending ? 'CHECKING' : 'AVAILABLE';
}

/** "Good morning" (05–11), "Good afternoon" (12–16), otherwise "Good evening", in the traveler's local time. */
export function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** The first word of the account name; the whole trimmed name when it has one word; '' when blank. */
export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

const positive = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export interface VehicleSummary {
  id: string;
  /** "Make Model", trimmed. */
  title: string;
  year: number | null;
  /** Rated (nameplate) battery capacity stored on the account; null when missing or not positive. */
  ratedCapacityKwh: number | null;
}

/** The facts a vehicle card may show (see the module note for what is left out and why). */
export function summarizeVehicle(vehicle: Pick<VehicleDto, 'id' | 'make' | 'model' | 'year' | 'batteryCapacityKwh'>): VehicleSummary {
  const year = Number(vehicle.year);
  return {
    id: vehicle.id,
    title: `${vehicle.make ?? ''} ${vehicle.model ?? ''}`.trim() || 'Vehicle',
    year: Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null,
    ratedCapacityKwh: positive(vehicle.batteryCapacityKwh),
  };
}

export interface RecentTripRow {
  id: string;
  from: string;
  to: string;
  /** ISO timestamp the trip was recorded. */
  recordedAt: string;
  distanceKm: number | null;
  durationMinutes: number | null;
  vehicleModel: string | null;
  /** Lifecycle label for a trip that is not a finished log (DEC-068); null for finished/legacy logs. */
  statusLabel: string | null;
  /** The live trip page for a planned, active or paused trip; null otherwise. */
  liveHref: string | null;
}

const LIVE_ROW_STATUS: Partial<Record<TripDto['status'], string>> = {
  PLANNED: 'Ready to start',
  ACTIVE: 'In progress',
  PAUSED: 'Paused',
  CANCELLED: 'Cancelled',
};

/** The most recently recorded trips, newest first; invalid or non-positive figures become null (not shown). */
export function recentTripRows(trips: readonly TripDto[], limit = 5): RecentTripRow[] {
  return [...trips]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit)
    .map((trip) => ({
      id: trip.id,
      from: trip.startLocationName?.trim() || 'Unknown start',
      to: trip.endLocationName?.trim() || 'Unknown destination',
      recordedAt: trip.createdAt,
      distanceKm: trip.distanceKm === 0 ? 0 : positive(trip.distanceKm),
      durationMinutes: positive(trip.durationMinutes),
      vehicleModel: trip.vehicleModel?.trim() || null,
      statusLabel: LIVE_ROW_STATUS[trip.status] ?? null,
      liveHref:
        trip.status === 'PLANNED' || trip.status === 'ACTIVE' || trip.status === 'PAUSED'
          ? `/trips/${encodeURIComponent(trip.id)}/live`
          : null,
    }));
}

/** "1,234 km" (rounded, Indian digit grouping). */
export function formatDistanceKm(km: number): string {
  return `${Math.round(km).toLocaleString('en-IN')} km`;
}

/** "45 min", "2 h", "2 h 05 min". */
export function formatDurationMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
}

/** "1 Nov 2026" in the traveler's locale conventions for India; '' for an unparseable value. */
export function formatRecordedDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export type SectionState = 'loading' | 'error' | 'empty' | 'ready';

/** One rule for every dashboard section: an error is never shown as empty, and loading is never shown as empty. */
export function sectionState(query: { isPending: boolean; isError: boolean; count: number }): SectionState {
  if (query.isError) return 'error';
  if (query.isPending) return 'loading';
  return query.count === 0 ? 'empty' : 'ready';
}

export type BatterySummary =
  | { kind: 'ESTIMATED'; sohPercent: number; logCount: number }
  | { kind: 'UNKNOWN' }
  | { kind: 'UNAVAILABLE' };

/**
 * The battery line of the vehicle card. Health is shown only as the backend's model estimate from recorded logs
 * (labelled Estimated); without logs it is Unknown; a failed request is Unavailable, never a number.
 */
export function batterySummary(health: BatteryHealthResponse | null | undefined, failed: boolean): BatterySummary {
  if (failed) return { kind: 'UNAVAILABLE' };
  if (!health) return { kind: 'UNKNOWN' };
  if (health.healthStatus !== 'ESTIMATED' || health.historicalLogs.length === 0) return { kind: 'UNKNOWN' };
  const soh = Number(health.currentSohPercent);
  if (!Number.isFinite(soh) || soh <= 0 || soh > 100) return { kind: 'UNKNOWN' };
  return { kind: 'ESTIMATED', sohPercent: soh, logCount: health.historicalLogs.length };
}
