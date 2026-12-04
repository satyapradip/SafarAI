import {
  DEFAULT_STATION_SEARCH_LIMIT,
  MAX_STATION_SEARCH_LENGTH,
  MIN_STATION_SEARCH_LENGTH,
  type BookingCapability,
  type ChargingStationDto,
  type ConnectorType,
  type DataSourceType,
  type StationStatus,
} from '@safarai/types';
import { isValidLatLng } from '@/lib/place-coordinates';
import { wizardPrefillHref } from '@/lib/place-selection';

/**
 * Station display rules (Charging Stations phase). Three different things are never mixed:
 * - the **listed status** of SafarAI's record (`status`; new records default to ACTIVE): not live status;
 * - **verified station information** (`lastVerifiedAt` on a source that is not user-reported);
 * - **live charging availability** (`availability`, see `station-availability.ts`).
 * Unknown values are always written out as unknown, never as 0 or blank.
 */

/** What each record source type means to a traveler. No label here says "verified" by itself. */
export const SOURCE_TYPE_LABELS: Readonly<Record<DataSourceType, string>> = {
  BEE: 'Bureau of Energy Efficiency data',
  OPEN_CHARGE_MAP: 'Open Charge Map (community data)',
  OCPI: 'Charging operator data (OCPI)',
  OPERATOR_API: 'Charging operator data',
  MANUAL_VERIFIED: 'Manually checked record',
  USER_REPORTED: 'User-reported',
  COMMERCIAL_API: 'Commercial data provider',
  OPEN_DATA_API: 'Open data provider',
};

/** A record created for QA or tests (e.g. source name `QA-FIXTURE`). Never presented as real station data. */
export function isTestFixtureSource(sourceName: string): boolean {
  return /\b(qa|test)[-_ ]?fixture\b/i.test(sourceName);
}

export type StationVerification =
  | { kind: 'TEST_FIXTURE'; label: string }
  | { kind: 'USER_REPORTED'; label: string }
  | { kind: 'UNVERIFIED'; label: string }
  | { kind: 'VERIFIED'; label: string; verifiedAt: string };

/**
 * Whether the station's identity facts (location, connectors, power) are verified. Only a non-user-reported,
 * non-fixture record with a `lastVerifiedAt` counts; `updatedAt`, `createdAt` and `fetchedAt` never do.
 */
export function stationVerification(
  station: Pick<ChargingStationDto, 'provenance' | 'lastVerifiedAt'>,
): StationVerification {
  if (isTestFixtureSource(station.provenance.sourceName)) {
    return { kind: 'TEST_FIXTURE', label: 'Test record, not real station data' };
  }
  if (station.provenance.sourceType === 'USER_REPORTED') {
    return { kind: 'USER_REPORTED', label: 'User-reported, not verified' };
  }
  if (!station.lastVerifiedAt || Number.isNaN(Date.parse(station.lastVerifiedAt))) {
    return { kind: 'UNVERIFIED', label: 'Not verified' };
  }
  return { kind: 'VERIFIED', label: 'Station details verified', verifiedAt: station.lastVerifiedAt };
}

/** The record's listed status. Never a live operational status. */
export const LISTING_STATUS_LABELS: Readonly<Record<StationStatus, string>> = {
  ACTIVE: 'Listed as active',
  UNDER_MAINTENANCE: 'Listed as under maintenance',
  OFFLINE: 'Listed as offline',
};

export const LISTING_STATUS_NOTE = 'Listing status in SafarAI records, not live operating status.';

export const BOOKING_CAPABILITY_LABELS: Readonly<Record<BookingCapability, string>> = {
  RESERVATION: 'The operator reports reservations; SafarAI cannot make one',
  START_SESSION: 'The operator reports app-started sessions; not available in SafarAI',
  EXTERNAL_BOOKING: 'Booked through the operator, not SafarAI',
  NONE: 'No booking reported',
  UNKNOWN: 'Booking options not reported',
};

export const CONNECTOR_LABELS: Readonly<Record<ConnectorType, string>> = {
  CCS2: 'CCS2',
  TYPE2: 'Type 2',
  CHADEMO: 'CHAdeMO',
  AC_TYPE1: 'Type 1',
  GB_T: 'GB/T',
};

export const NOT_REPORTED = 'Not reported';

export function powerLabel(kw: number | null): string {
  return kw === null ? NOT_REPORTED : `${kw} kW`;
}

export function tariffLabel(perKwh: number | null): string {
  return perKwh === null ? NOT_REPORTED : `₹${perKwh} per kWh`;
}

export function quantityLabel(quantity: number | null): string {
  return quantity === null ? NOT_REPORTED : String(quantity);
}

/** Straight-line distance from the search location (not a road distance); null when not a location search. */
export function straightLineDistanceLabel(meters: number | undefined): string | null {
  if (meters === undefined || !Number.isFinite(meters) || meters < 0) return null;
  const amount = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  return `${amount} straight-line`;
}

/** An absolute date-time, or null when the value cannot be read. */
export function dateTimeLabel(iso: string | null | undefined, locale = 'en-IN'): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(t));
}

/** An OpenStreetMap link to the station's recorded coordinates; null when they are not usable. */
export function openStreetMapHref(latitude: number, longitude: number): string | null {
  if (!isValidLatLng({ latitude, longitude })) return null;
  const lat = latitude.toFixed(6);
  const lng = longitude.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

export function stationDetailsHref(stationId: string): string {
  return `/stations/${encodeURIComponent(stationId)}`;
}

// --- Search query ---------------------------------------------------------------------------------------

/** Radius of a location search on the stations page. */
export const STATION_SEARCH_RADIUS_KM = 150;

export interface StationSearchInput {
  centre: { lat: number; lng: number } | null;
  search: string;
  /** Read only: the query builder never changes the caller's selection. */
  connectors: readonly ConnectorType[];
  minPowerKw?: number;
  availableOnly: boolean;
  limit?: number;
}

export type StationSearchQuery =
  | { ok: true; kind: 'LOCATION' | 'NAME' | 'LOCATION_AND_NAME'; query: string; limit: number }
  | { ok: false; reason: 'NOTHING_TO_SEARCH' | 'SEARCH_TOO_SHORT' };

/** Trimmed, length-capped search text. */
export function normaliseStationSearch(text: string): string {
  return text.trim().slice(0, MAX_STATION_SEARCH_LENGTH);
}

/**
 * The `GET /stations` query string. A name search works without a location; a distance search needs the
 * whole location. Nothing is requested without one of them (the API rejects that too).
 */
export function buildStationSearchQuery(input: StationSearchInput): StationSearchQuery {
  const search = normaliseStationSearch(input.search);
  const hasSearch = search.length >= MIN_STATION_SEARCH_LENGTH;
  const hasCentre = input.centre !== null && isValidLatLng({ latitude: input.centre.lat, longitude: input.centre.lng });

  if (!hasCentre && !hasSearch) {
    return { ok: false, reason: search.length > 0 ? 'SEARCH_TOO_SHORT' : 'NOTHING_TO_SEARCH' };
  }

  const limit = input.limit ?? DEFAULT_STATION_SEARCH_LIMIT;
  const params = new URLSearchParams();
  if (hasCentre && input.centre) {
    params.set('latitude', String(input.centre.lat));
    params.set('longitude', String(input.centre.lng));
    params.set('radiusKm', String(STATION_SEARCH_RADIUS_KM));
  }
  if (hasSearch) params.set('search', search);
  for (const connector of input.connectors) params.append('connectorTypes', connector);
  if (input.minPowerKw) params.set('minPowerKw', String(input.minPowerKw));
  if (input.availableOnly) params.set('availableOnly', 'true');
  params.set('limit', String(limit));

  return {
    ok: true,
    kind: hasCentre && hasSearch ? 'LOCATION_AND_NAME' : hasCentre ? 'LOCATION' : 'NAME',
    query: params.toString(),
    limit,
  };
}

export type StationSort = 'distance' | 'name' | 'power' | 'tariff';

/** Sorts a copy of the list. Unknown power or tariff sorts last; distance only applies to a location search. */
export function sortStations(stations: ChargingStationDto[], sort: StationSort): ChargingStationDto[] {
  const unknownLast = (a: number | null | undefined, b: number | null | undefined, dir: 1 | -1) => {
    const aKnown = a !== null && a !== undefined;
    const bKnown = b !== null && b !== undefined;
    if (!aKnown) return bKnown ? 1 : 0;
    if (!bKnown) return -1;
    return (a - b) * dir;
  };
  const list = [...stations];
  switch (sort) {
    case 'distance':
      return list.sort((a, b) => unknownLast(a.distanceMeters, b.distanceMeters, 1));
    case 'power':
      return list.sort((a, b) => unknownLast(a.maxPowerKw, b.maxPowerKw, -1));
    case 'tariff':
      return list.sort((a, b) => unknownLast(a.tariffPerKwh, b.tariffPerKwh, 1));
    case 'name':
    default:
      return list.sort((a, b) => a.name.localeCompare(b.name));
  }
}

// --- Station details loading ----------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a route id can name a stored station (the API answers 404 for anything else). */
export function isStationIdShape(id: string | undefined | null): id is string {
  return typeof id === 'string' && UUID.test(id);
}

/** A failed details load: the station does not exist, or it could not be loaded (retry makes sense). */
export function stationLoadFailure(err: unknown): 'NOT_FOUND' | 'FAILED' {
  const e = err as { statusCode?: unknown; code?: unknown } | null;
  return e && (e.statusCode === 404 || e.code === 'NOT_FOUND') ? 'NOT_FOUND' : 'FAILED';
}

/** Planner link with the station's address as destination search text (no coordinates are passed). */
export function planTripToStationHref(station: Pick<ChargingStationDto, 'address' | 'name'>): string {
  return wizardPrefillHref('', station.address.trim() || station.name);
}
