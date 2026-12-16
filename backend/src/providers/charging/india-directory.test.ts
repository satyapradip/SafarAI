import { afterEach, describe, expect, it, vi } from 'vitest';
import { discoveryRequestSchema } from '@safarai/types';
import { config, loadConfig } from '../../config/index.js';
import { discover } from '../../services/discovery.service.js';
import { stationService } from '../../services/station.service.js';
import { routingService } from '../../services/routing.service.js';
import { CorridorFinder } from '../../domain/routing/corridor-finder.js';
import { buildPolyline } from '../../domain/routing/route-geometry.js';
import { canonicalRoute } from '../routing/__fixtures__/routing.js';
import { INDIA_SOURCE, indiaListings, indiaQueries, nearbyIndia } from './india-directory.js';

const original = { ...config };
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.assign(config, original);
});
const origin = { latitude: 26.0112, longitude: 81.012 };
const row = {
  operator: 'Fixture Energy',
  address: 'Test Avenue',
  latitude: 26.012,
  longitude: 81.015,
  mixed_admin: false,
  location_quality: 'ok',
  vehicle_classes: ['car'],
  standards: ['TYPE2_AC', 'CCS2', 'BHARAT_AC001', 'CCS2'],
  max_power_kw: 500,
};
const source = {
  publisher: 'Bureau of Energy Efficiency (BEE), Ministry of Power, Government of India',
  snapshot_label: 'till 26th October 2025',
};
const body = (data: unknown[]) => ({ success: true, meta: { source }, data });
const network = (payload: unknown) => {
  const fetcher = vi.fn(async (_url: URL) => Response.json(payload));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
};

describe('optional Indian charging directory', () => {
  it('is off by default and accepts only explicit flags', () => {
    expect(loadConfig({})).toMatchObject({
      success: true,
      config: { INDIA_DIRECTORY_ENABLED: 'false' },
    });
    expect(loadConfig({ INDIA_DIRECTORY_ENABLED: 'yes' }).success).toBe(false);
  });
  it('does not infer a power, availability or bookable station from a historical listing', () => {
    expect(indiaListings(body([row]))).toMatchObject([
      {
        name: 'Fixture Energy · Test Avenue',
        connectors: ['TYPE2', 'CCS2'],
        source: INDIA_SOURCE,
        status: 'UNKNOWN',
        observedAt: null,
        powerKw: null,
        stationId: null,
        snapshotDate: '2025-10-26',
      },
    ]);
  });
  it('rejects unreviewed snapshots and distinguishes empty pages from corrupt responses', () => {
    expect(indiaListings(body([]))).toEqual([]);
    expect(() =>
      indiaListings({ ...body([row]), meta: { source: { ...source, snapshot_label: 'other' } } })
    ).toThrow();
    expect(() => indiaListings(body([{}]))).toThrow();
    expect(() => indiaListings(body(Array(101).fill(row)))).toThrow();
  });
  it('drops ambiguous, suspect, restricted and two-wheeler-only locations', () => {
    expect(
      indiaListings(
        body([
          row,
          { ...row, address: 'Another road' },
          { ...row, latitude: 27, location_quality: 'suspect' },
          { ...row, latitude: 28, mixed_admin: true },
          { ...row, latitude: 29, address: 'Staff only' },
          { ...row, latitude: 30, vehicle_classes: ['two_three_wheeler'] },
        ])
      )
    ).toEqual([]);
  });
  it('coalesces requests, rounds coordinates and limits upstream query scope', async () => {
    const fetcher = network(body([row]));
    await Promise.all([nearbyIndia(origin, 10, ['TYPE2']), nearbyIndia(origin, 10, ['TYPE2'])]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const url = fetcher.mock.calls[0][0];
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: '26.00',
      lng: '81.00',
      radius: '15',
      vehicle: 'car',
      limit: '100',
      connector: 'TYPE2_AC',
    });
  });
  it('bounds long trips and samples the interior of each section', () => {
    const line = buildPolyline([
      [81, 26],
      [88, 26],
      [95, 26],
    ]);
    const queries = indiaQueries(origin, 25, line);
    expect(queries).toHaveLength(8);
    expect(queries[0].center.longitude).toBeGreaterThan(81);
    expect(queries[7].center.longitude).toBeLessThan(95);
  });
  it('keeps the exact radius and plug filter when the mirror returns extra rows', async () => {
    Object.assign(config, {
      INDIA_DIRECTORY_ENABLED: 'true',
      OPEN_CHARGE_MAP_API_KEY: '',
      OLA_DISCOVERY_ENABLED: 'false',
    });
    vi.spyOn(stationService, 'listStations').mockResolvedValue([]);
    network(
      body([row, { ...row, latitude: 26.12 }, { ...row, latitude: 26.02, standards: ['CHADEMO'] }])
    );
    const result = await discover(
      discoveryRequestSchema.parse({ origin, kind: 'chargers', radiusKm: 5, connectors: ['CCS2'] })
    );
    expect(result.items).toHaveLength(1);
    expect(result.limited).toBe(true);
  });
  it('does not shrink the gap or assign road distances to historical leads', async () => {
    Object.assign(config, {
      INDIA_DIRECTORY_ENABLED: 'true',
      OPEN_CHARGE_MAP_API_KEY: '',
      OLA_DISCOVERY_ENABLED: 'false',
    });
    vi.spyOn(CorridorFinder, 'fetchCorridorStations').mockResolvedValue({
      status: 'AVAILABLE',
      stations: [],
    });
    vi.spyOn(routingService, 'calculate').mockResolvedValue({
      route: {
        status: 'READY',
        data: canonicalRoute({
          geometry: {
            type: 'LineString',
            coordinates: [
              [81, 26],
              [82, 26],
            ],
          },
        }),
        completedAt: new Date().toISOString(),
      },
      source: 'CACHE',
      attempts: [],
    });
    network(body([{ ...row, longitude: 81.5 }]));
    const result = await discover(
      discoveryRequestSchema.parse({
        origin,
        destination: { latitude: 26, longitude: 82 },
        kind: 'chargers',
      })
    );
    expect(result.items).toMatchObject([{ roadMeters: null, status: 'UNKNOWN' }]);
    expect(result.largestGapKm).toBeGreaterThan(95);
  });
  it('leaves the saved directory available during upstream errors', async () => {
    Object.assign(config, {
      INDIA_DIRECTORY_ENABLED: 'true',
      OPEN_CHARGE_MAP_API_KEY: '',
      OLA_DISCOVERY_ENABLED: 'false',
    });
    vi.spyOn(stationService, 'listStations').mockResolvedValue([]);
    network({ success: false });
    const result = await discover(
      discoveryRequestSchema.parse({ origin, kind: 'chargers', radiusKm: 3 })
    );
    expect(result.failedSources).toContain(INDIA_SOURCE);
    expect(result.sources).toContain('SafarAI');
  });
});
