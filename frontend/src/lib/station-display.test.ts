import { describe, it, expect } from 'vitest';
import type { ChargingStationDto } from '@safarai/types';
import {
  BOOKING_CAPABILITY_LABELS,
  LISTING_STATUS_LABELS,
  SOURCE_TYPE_LABELS,
  buildStationSearchQuery,
  isStationIdShape,
  isTestFixtureSource,
  openStreetMapHref,
  planTripToStationHref,
  powerLabel,
  quantityLabel,
  sortStations,
  stationDetailsHref,
  stationLoadFailure,
  stationVerification,
  straightLineDistanceLabel,
  tariffLabel,
} from './station-display';

/** A deterministic station (NOT real station data). */
function station(overrides: Partial<ChargingStationDto> = {}): ChargingStationDto {
  return {
    id: '11111111-0000-4000-8000-000000000001',
    name: 'Fixture Station',
    networkName: 'Fixture Net',
    address: 'Fixture Road, Test Town',
    latitude: 18.5,
    longitude: 73.8,
    connectors: [],
    connectorTypes: [],
    maxPowerKw: null,
    tariffPerKwh: null,
    totalSlots: null,
    availableSlots: null,
    availability: { state: 'UNKNOWN', availableCount: null, totalCount: null, freshness: 'UNKNOWN', provenance: null },
    bookingCapability: 'UNKNOWN',
    status: 'ACTIVE',
    provenance: { sourceType: 'OPERATOR_API', sourceName: 'Example CPO', fetchedAt: '2026-10-01T00:00:00.000Z' },
    lastVerifiedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-10-30T00:00:00.000Z',
    ...overrides,
  };
}

describe('stationVerification: verified only on evidence', () => {
  it('never calls a QA fixture verified, even with a verification time', () => {
    const v = stationVerification(
      station({ provenance: { sourceType: 'MANUAL_VERIFIED', sourceName: 'QA-FIXTURE', fetchedAt: '2026-10-01T00:00:00.000Z' }, lastVerifiedAt: '2026-10-02T00:00:00.000Z' })
    );
    expect(v.kind).toBe('TEST_FIXTURE');
    expect(v.label).not.toMatch(/^verified|station details verified/i);
  });

  it('never calls a user-reported record verified', () => {
    const v = stationVerification(
      station({ provenance: { sourceType: 'USER_REPORTED', sourceName: 'community', fetchedAt: '2026-10-01T00:00:00.000Z' }, lastVerifiedAt: '2026-10-02T00:00:00.000Z' })
    );
    expect(v).toEqual({ kind: 'USER_REPORTED', label: 'User-reported, not verified' });
  });

  it('needs lastVerifiedAt; createdAt, updatedAt and fetchedAt never count', () => {
    expect(stationVerification(station()).kind).toBe('UNVERIFIED');
    expect(stationVerification(station({ lastVerifiedAt: 'not a date' })).kind).toBe('UNVERIFIED');
    expect(stationVerification(station({ lastVerifiedAt: '2026-09-15T10:00:00.000Z' }))).toEqual({
      kind: 'VERIFIED',
      label: 'Station details verified',
      verifiedAt: '2026-09-15T10:00:00.000Z',
    });
  });

  it('recognises test fixture source names', () => {
    for (const name of ['QA-FIXTURE', 'qa_fixture', 'unit-test-fixture', 'QA Fixture']) expect(isTestFixtureSource(name), name).toBe(true);
    for (const name of ['Example CPO', 'station-admin-portal', 'Open Charge Map']) expect(isTestFixtureSource(name), name).toBe(false);
  });

  it('no source-type label claims verification on its own', () => {
    for (const label of Object.values(SOURCE_TYPE_LABELS)) expect(label).not.toMatch(/\bverified\b/i);
  });
});

describe('listing status, booking and unknown values', () => {
  it('labels the status as a listing, never as live or open', () => {
    for (const label of Object.values(LISTING_STATUS_LABELS)) {
      expect(label).toMatch(/^Listed as /);
      expect(label).not.toMatch(/open|live|available/i);
    }
  });

  it('never offers or claims a reservation', () => {
    for (const label of Object.values(BOOKING_CAPABILITY_LABELS)) {
      expect(label).not.toMatch(/guarantee|confirmed|reserve now|book now/i);
    }
    expect(BOOKING_CAPABILITY_LABELS.RESERVATION).toContain('SafarAI cannot make one');
  });

  it('keeps unknown power, quantity and tariff unknown (never 0)', () => {
    expect(powerLabel(null)).toBe('Not reported');
    expect(quantityLabel(null)).toBe('Not reported');
    expect(tariffLabel(null)).toBe('Not reported');
    expect(powerLabel(60)).toBe('60 kW');
    expect(quantityLabel(2)).toBe('2');
    expect(tariffLabel(18.5)).toBe('₹18.5 per kWh');
  });

  it('says a distance is straight-line and shows none without one', () => {
    expect(straightLineDistanceLabel(undefined)).toBeNull();
    expect(straightLineDistanceLabel(-1)).toBeNull();
    expect(straightLineDistanceLabel(850)).toBe('850 m straight-line');
    expect(straightLineDistanceLabel(12_340)).toBe('12.3 km straight-line');
  });
});

describe('links', () => {
  it('opens OpenStreetMap at the recorded coordinates only', () => {
    expect(openStreetMapHref(18.520431, 73.856743)).toBe(
      'https://www.openstreetmap.org/?mlat=18.520431&mlon=73.856743#map=16/18.520431/73.856743'
    );
    expect(openStreetMapHref(0, 0)).toBeNull();
    expect(openStreetMapHref(91, 73)).toBeNull();
    expect(openStreetMapHref(Number.NaN, 73)).toBeNull();
  });

  it('builds the details link and a text-only planner prefill (no coordinates in the URL)', () => {
    expect(stationDetailsHref('11111111-0000-4000-8000-000000000001')).toBe('/stations/11111111-0000-4000-8000-000000000001');
    const href = planTripToStationHref(station());
    expect(href).toBe('/trips/plan?to=Fixture+Road%2C+Test+Town');
    expect(href).not.toMatch(/lat|lng|18\.5|73\.8/);
    expect(planTripToStationHref(station({ address: '   ' }))).toBe('/trips/plan?to=Fixture+Station');
  });

  it('tells an id that cannot name a station from one that can, and a 404 from other failures', () => {
    expect(isStationIdShape('11111111-0000-4000-8000-000000000001')).toBe(true);
    for (const id of ['', 'abc', '1 OR 1=1', undefined, null]) expect(isStationIdShape(id), String(id)).toBe(false);
    expect(stationLoadFailure({ code: 'NOT_FOUND', statusCode: 404 })).toBe('NOT_FOUND');
    expect(stationLoadFailure({ code: 'NETWORK_ERROR', statusCode: 0 })).toBe('FAILED');
    expect(stationLoadFailure({ code: 'SERVER_ERROR', statusCode: 503 })).toBe('FAILED');
    expect(stationLoadFailure(new Error('boom'))).toBe('FAILED');
  });
});

describe('buildStationSearchQuery', () => {
  const base = { centre: null, search: '', connectors: [], availableOnly: false } as const;

  it('requests nothing without a location or a name', () => {
    expect(buildStationSearchQuery(base)).toEqual({ ok: false, reason: 'NOTHING_TO_SEARCH' });
    expect(buildStationSearchQuery({ ...base, search: ' a ' })).toEqual({ ok: false, reason: 'SEARCH_TOO_SHORT' });
    // An unusable centre is no centre.
    expect(buildStationSearchQuery({ ...base, centre: { lat: 0, lng: 0 } }).ok).toBe(false);
  });

  it('searches by name without a location (no coordinates, no radius)', () => {
    const q = buildStationSearchQuery({ ...base, search: '  Fixture  ' });
    expect(q).toMatchObject({ ok: true, kind: 'NAME', limit: 50 });
    const params = new URLSearchParams(q.ok ? q.query : '');
    expect(params.get('search')).toBe('Fixture');
    expect(params.has('latitude')).toBe(false);
    expect(params.has('longitude')).toBe(false);
    expect(params.has('radiusKm')).toBe(false);
  });

  it('sends the whole location with a radius for a distance search, and every filter to the API', () => {
    const q = buildStationSearchQuery({
      centre: { lat: 18.52, lng: 73.86 },
      search: '',
      connectors: ['CCS2', 'TYPE2'],
      minPowerKw: 50,
      availableOnly: true,
      limit: 20,
    });
    expect(q).toMatchObject({ ok: true, kind: 'LOCATION', limit: 20 });
    const params = new URLSearchParams(q.ok ? q.query : '');
    expect(params.get('latitude')).toBe('18.52');
    expect(params.get('longitude')).toBe('73.86');
    expect(params.get('radiusKm')).toBe('150');
    expect(params.getAll('connectorTypes')).toEqual(['CCS2', 'TYPE2']);
    expect(params.get('minPowerKw')).toBe('50');
    expect(params.get('availableOnly')).toBe('true');
    expect(params.get('limit')).toBe('20');
    expect(params.has('search')).toBe(false);
  });

  it('combines a name and a location', () => {
    expect(buildStationSearchQuery({ ...base, centre: { lat: 18.52, lng: 73.86 }, search: 'Net' })).toMatchObject({
      ok: true,
      kind: 'LOCATION_AND_NAME',
    });
  });
});

describe('sortStations', () => {
  const a = station({ id: 'a', name: 'Bravo', maxPowerKw: null, tariffPerKwh: 20, distanceMeters: 3000 });
  const b = station({ id: 'b', name: 'Alpha', maxPowerKw: 60, tariffPerKwh: null, distanceMeters: 1000 });
  const c = station({ id: 'c', name: 'Charlie', maxPowerKw: 30, tariffPerKwh: 15 });

  it('sorts unknown power, tariff and distance last, never as zero', () => {
    expect(sortStations([a, b, c], 'power').map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(sortStations([a, b, c], 'tariff').map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(sortStations([a, b, c], 'distance').map((s) => s.id)).toEqual(['b', 'a', 'c']);
    expect(sortStations([a, b, c], 'name').map((s) => s.id)).toEqual(['b', 'a', 'c']);
  });

  it('does not mutate the input', () => {
    const list = [a, b, c];
    sortStations(list, 'power');
    expect(list.map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });
});
