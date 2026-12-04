import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Charging Stations phase source guards: station search semantics, the separation of listed status /
// verification / live availability, no booking claims, and station details links from the cards and the
// trip charging card. Behaviour of the helpers is covered in lib/station-display.test.ts.

const SRC = join(__dirname);

/** Source without comments, so a guard never passes or fails because of a comment. */
function code(relPath: string): string {
  const raw = readFileSync(join(SRC, relPath), 'utf8');
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const LIST = 'app/(dashboard)/stations/page.tsx';
const DETAILS = 'app/(dashboard)/stations/[id]/page.tsx';
const CARD = 'components/station/StationCard.tsx';
const FILTERS = 'components/station/StationFilterBar.tsx';
const PLAN_CARD = 'components/route/ChargingPlanCard.tsx';
const MAP = 'components/map/StationLocatorMap.tsx';

describe('stations list: every filter goes to the API', () => {
  it('builds one API query and filters nothing by text in the browser', () => {
    const page = code(LIST);
    expect(page).toContain('apiClient<ChargingStationDto[]>(`/stations?${request.query}`)');
    expect(page).not.toMatch(/\.toLowerCase\(\)\.includes\(/);
    expect(page).not.toMatch(/selectedConnectors\.some\(/);
    expect(page).not.toMatch(/maxPowerKw \?\? 0/);
    // Sorting is the shared helper (unknown values last), and distance only exists with a location.
    expect(page).toContain('sortStations(stations, effectiveSort)');
    expect(page).toContain("sortBy === 'distance' && !centre ? 'name' : sortBy");
    expect(code(FILTERS)).toContain('{canSortByDistance && <option value="distance">');
  });

  it('states the data limits and the result limit', () => {
    const page = code(LIST);
    expect(page).toContain('data-testid="stations-data-limits"');
    expect(page).toContain('data-testid="stations-limit-reached"');
    expect(page).toContain('straight-line');
  });

  it('suggests no networks, highways or unsupported plug claims', () => {
    const filters = code(FILTERS);
    expect(filters).not.toMatch(/highway|Tata|Jio-bp|Rapid|DC Fast|350 kW/i);
  });
});

describe('listed status, verification and live availability stay separate', () => {
  it('the card shows three separate badges and the record source', () => {
    const card = code(CARD);
    expect(card).toContain('LISTING_STATUS_LABELS[station.status]');
    expect(card).toContain('stationVerification(station)');
    expect(card).toContain('describeStationAvailability(station.availability)');
    expect(card).toContain('SOURCE_TYPE_LABELS[station.provenance.sourceType]');
    // The listed status no longer replaces the availability badge.
    expect(card).not.toContain("station.status !== 'ACTIVE'");
  });

  it('the details page shows each timestamp for what it is', () => {
    const details = code(DETAILS);
    expect(details).toContain('dateTimeLabel(station.provenance.fetchedAt)');
    expect(details).toContain('dateTimeLabel(station.provenance.observedAt)');
    expect(details).toContain('dateTimeLabel(station.createdAt)');
    expect(details).toContain('dateTimeLabel(station.updatedAt)');
    expect(details).toContain('A change to the record, not a verification.');
    expect(details).toContain('verification.verifiedAt');
    // updatedAt is never used for verification or availability age.
    expect(details).not.toMatch(/updatedAt[^\n]*(verif|availab)/i);
    expect(details).toContain("Availability isn't currently reported by the source.");
  });

  it('the details page lists each connector with unknown values written out', () => {
    const details = code(DETAILS);
    expect(details).toContain('powerLabel(c.powerKw)');
    expect(details).toContain('quantityLabel(c.quantity)');
    expect(details).toContain('tariffLabel(c.tariffPerKwh)');
    expect(details).toContain('data-testid="station-connectors-unknown"');
  });
});

describe('no booking or reservation is offered', () => {
  it.each([LIST, DETAILS, CARD, MAP, PLAN_CARD])('%s has no reserve or booking action', (file) => {
    const src = code(file);
    expect(src).not.toMatch(/>\s*Reserve\b|Book (now|a slot)|\/book\b|guarantee(d)? (slot|charger|reservation)/i);
  });

  it('the details page says SafarAI cannot reserve a charger', () => {
    const details = code(DETAILS);
    expect(details).toContain('BOOKING_CAPABILITY_LABELS[station.bookingCapability]');
    expect(details).toContain('SafarAI cannot reserve a charger');
  });
});

describe('details page states and links', () => {
  it('has an h1 in every state and goes back to the station list, not browser history', () => {
    const details = code(DETAILS);
    expect(details.match(/<PageHeader/g)?.length).toBeGreaterThanOrEqual(4);
    expect(details).not.toContain('router.back()');
    expect(details).toContain('href="/stations"');
    expect(details).toContain('data-testid="station-not-found"');
    expect(details).toContain('data-testid="station-load-failed"');
    expect(details).toContain('if (!isStationIdShape(stationId))');
  });

  it('opens OpenStreetMap at the recorded coordinates and pre-fills the planner with text only', () => {
    const details = code(DETAILS);
    expect(details).toContain('openStreetMapHref(station.latitude, station.longitude)');
    expect(details).toContain('rel="noopener noreferrer"');
    expect(details).toContain('planTripToStationHref(station)');
  });
});

describe('station details links', () => {
  it('the station card and the map popup link to the details page', () => {
    expect(code(CARD)).toContain('stationDetailsHref(station.id)');
    expect(code(MAP)).toContain('stationDetailsHref(st.id)');
  });

  it('ChargingPlanCard links stops and candidates to details, and candidates stay unconfirmed', () => {
    const card = code(PLAN_CARD);
    expect(card).toContain('<StationDetailsLink stationId={stop.stationId}');
    expect(card).toContain('<StationDetailsLink stationId={candidate.stationId}');
    expect(card).toContain('{CHARGING_UI_COPY.candidateHeading}');
    expect(card).toContain('Not confirmed stops');
    expect(card).toContain("s.sourceType === 'USER_REPORTED' && ', not verified'");
    expect(card).toContain('isTestFixtureSource(s.sourceName)');
  });
});
