import jwt from 'jsonwebtoken';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { Prisma } from '@prisma/client';
import { loadConfig } from '../config/index.js';
import { afterEach, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { discoveryRequestSchema, reportStationSchema } from '@safarai/types';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { listing, operatorListings, nearbyOsm } from '../providers/charging/discovery.js';
import { drivingLegs, nearbyOla, searchAddress } from '../providers/ola-discovery.js';
import { backupElevation } from '../providers/routing/backup-elevation.js';
import { coalesce, providerJson } from '../providers/discovery-http.js';
import { buildPolyline, projectOntoPolyline } from '../domain/routing/route-geometry.js';
import { largestGapKm, position, shortlist, spaced } from '../domain/charging/discovery.js';
import { stationService } from './station.service.js';
import { addRoadDistances, discover } from './discovery.service.js';
import { routingService } from './routing.service.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import { canonicalRoute } from '../providers/routing/__fixtures__/routing.js';
import { decodePolyline } from '../providers/routing/polyline.js';

const original = { ...config };
const origin = { latitude: 26, longitude: 81 };
const destination = { latitude: 26, longitude: 82 };
const query = discoveryRequestSchema.parse({ origin, kind: 'chargers' });
const first = listing({ ...origin, longitude: 81.01, name: 'Local Stop' }, 'Local');
const second = listing({ ...origin, longitude: 81.02, name: 'Operator' }, 'Operator');
const json = (data: unknown) => new Response(JSON.stringify(data));
const leg = (distance: number, duration: number) => ({ status: 'OK', distance, duration });
const line = buildPolyline([
  [81, 26],
  [82, 26],
]);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.assign(config, original);
});

describe('backend charger ranking', () => {
  it('keeps adjacent networks distinct and never transfers availability across duplicates', () => {
    const rows = shortlist(
      [
        first,
        { ...first, name: 'Local-Stop', status: 'AVAILABLE' },
        { ...first, name: 'Other' },
        { ...first, latitude: 10 },
      ],
      query
    );
    expect(rows.map((r) => r.name)).toEqual(['Local Stop', 'Other']);
    expect(rows[0]).toMatchObject({ status: 'UNKNOWN', roadMeters: null });
    expect(rows[0].distanceMeters).toBeGreaterThan(990);
  });
  it('never shows an incompatible station as an untyped duplicate', () => {
    const rows = shortlist(
      [first, { ...first, connectors: ['TYPE2'] }, { ...second, connectors: ['CCS2'] }],
      { ...query, connectors: ['CCS2'] }
    );
    expect(rows.map((r) => r.name)).toEqual(['Operator']);
  });
  it('prefers a compatible listing over an untyped or incompatible duplicate', () => {
    const rows = shortlist(
      [first, { ...first, connectors: ['TYPE2'] }, { ...first, connectors: ['CCS2'] }, second],
      { ...query, connectors: ['CCS2'] }
    );
    expect(rows.map((row) => row.connectors)).toEqual([['CCS2'], []]);
  });
  it('preserves endpoints and identifies gaps between listed stops', () => {
    expect(position(line, 0).longitude).toBeCloseTo(81);
    expect(position(line, line.totalMeters).longitude).toBeCloseTo(82);
    expect(spaced([1, 2, 3, 4, 5], 3)).toEqual([1, 3, 5]);
    expect(largestGapKm(line, shortlist([first], query, line))).toBe(99);
  });
  it('matches a full projection across block boundaries and excludes distant points', () => {
    const points = Array.from({ length: 501 }, (_, i): [number, number] => [
      80 + i * 0.01,
      26 + 0.1 * Math.sin(i / 100),
    ]);
    const poly = buildPolyline(points);
    for (const i of [0, 63, 64, 65, 113, 255, 500]) {
      const [lon, lat] = points[i];
      const row = { ...first, longitude: lon, latitude: lat + 0.008 };
      const actual = shortlist([row], { ...query, radiusKm: 1 }, poly)[0];
      const expected = projectOntoPolyline(poly, [lon, lat + 0.008]);
      expect(actual.distanceMeters).toBe(Math.round(expected.best.distanceMeters));
      expect(actual.alongMeters).toBe(Math.round(expected.best.alongMeters));
    }
    expect(shortlist([{ ...first, latitude: 20 }], query, poly)).toHaveLength(0);
  });
  it('does not assign an arbitrary point on a repeated route', () => {
    const loop = buildPolyline([
      [81, 26],
      [82, 26],
      [81, 26],
    ]);
    expect(shortlist([first], query, loop)[0].alongMeters).toBeNull();
  });
  it('orders known roads by distance and leaves failed cells unknown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({
          status: 'OK',
          rows: [{ elements: [leg(3000, 330), leg(2500, 170), { status: 'NOT_FOUND' }] }],
        })
      )
    );
    const rows = shortlist([first, second, { ...second, name: 'Extra', longitude: 81.03 }], query);
    await addRoadDistances(rows, origin);
    expect(rows.map((r) => r.roadMinutes)).toEqual([3, 6, null]);
  });
  it('requires a reverse leg and adds asymmetric directions without assuming a return speed', async () => {
    const network = vi
      .fn()
      .mockResolvedValueOnce(json({ status: 'OK', rows: [{ elements: [leg(200, 60)] }] }))
      .mockResolvedValueOnce(json({ status: 'OK', rows: [{ elements: [leg(550, 61)] }] }));
    vi.stubGlobal('fetch', network);
    const rows = shortlist([first], query, line);
    await addRoadDistances(rows, origin, line);
    expect(rows[0]).toMatchObject({ roadMeters: 750, roadMinutes: 3 });
  });
});

describe('provider data, freshness and resilience', () => {
  it('rejects malformed matrix dimensions', async () => {
    vi.stubGlobal('fetch', async () => json({ status: 'OK', rows: [] }));
    await expect(drivingLegs([origin], [first])).rejects.toThrow('Mismatched');
  });
  it('resolves lowercase Ola predictions with no coordinates through details and rejects sentinels', async () => {
    const network = vi
      .fn()
      .mockResolvedValueOnce(
        json({ status: 'ok', predictions: [{ place_id: '1', description: 'Park' }] })
      )
      .mockResolvedValueOnce(
        json({ result: { name: 'Park', geometry: { location: { lat: 26, lng: 81 } } } })
      )
      .mockResolvedValueOnce(
        json({
          status: 'ok',
          predictions: [
            { description: 'Park', geometry: { location: { lat: 26, lng: 81 } } },
            { name: 'bad', lat: 0, lng: 0 },
          ],
        })
      );
    vi.stubGlobal('fetch', network);
    config.OLA_MAPS_API_KEY = 'test-only';
    expect(await nearbyOla(origin, 'tourist_attraction')).toEqual([{ name: 'Park', ...origin }]);
    expect(await searchAddress('Park')).toEqual([{ name: 'Park', ...origin, source: 'OLA_MAPS' }]);
  });
  it('does not treat unrelated venues as Ola charging sites', async () => {
    vi.stubGlobal('fetch', async () =>
      json({
        status: 'ok',
        predictions: [
          { name: 'Cafe', types: ['restaurant'], lat: 26, lng: 81 },
          { name: 'Fast charger', types: ['ola-hypercharger'], lat: 26, lng: 81.1 },
        ],
      })
    );
    expect(await nearbyOla(origin, 'ola-hypercharger')).toEqual([
      { name: 'Fast charger', latitude: 26, longitude: 81.1 },
    ]);
  });
  it('uses Photon when Ola has no results and keeps coordinate order', async () => {
    config.OLA_MAPS_API_KEY = 'test-only';
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(json({ predictions: [] }))
        .mockResolvedValueOnce(json({ geocodingResults: [] }))
        .mockResolvedValueOnce(
          json({
            features: [{ properties: { name: 'City' }, geometry: { coordinates: [81, 26] } }],
          })
        )
    );
    expect((await searchAddress('City'))[0]).toMatchObject({ ...origin, source: 'OPENSTREETMAP' });
  });
  it('accepts only public Indian OCPI stations and expires availability', () => {
    const now = Date.now();
    const site = {
      name: 'Operator',
      country: 'IND',
      publish: true,
      coordinates: origin,
      evses: [
        {
          status: 'AVAILABLE',
          last_updated: new Date(now).toISOString(),
          connectors: [{ standard: 'IEC_62196_T2_COMBO', max_electric_power: 50000 }],
        },
      ],
    };
    const data = {
      status_code: 1000,
      data: [site, { ...site, publish: false }, { ...site, country: 'GBR' }],
    };
    expect(operatorListings(data, now)).toMatchObject([
      { status: 'AVAILABLE', powerKw: 50, connectors: ['CCS2'] },
    ]);
    expect(operatorListings(data, now + 120001)[0].status).toBe('UNKNOWN');
    expect(operatorListings(data, now - 1)[0].status).toBe('UNKNOWN');
  });
  it('keeps OSM private records out and maps socket counts', async () => {
    const node = { lat: 26, lon: 81, tags: { name: 'Acme', 'socket:type2': '2' } };
    vi.stubGlobal('fetch', async () =>
      json({ elements: [node, { ...node, tags: { access: 'private' } }] })
    );
    expect(await nearbyOsm('https://example.test/osm', origin, 5)).toMatchObject([
      { name: 'Acme', connectors: ['TYPE2'] },
    ]);
  });
  it('searches the full Overpass line in latitude-first order and rejects partial timeouts', async () => {
    let query = '';
    vi.stubGlobal('fetch', async (_url: URL, init: RequestInit) => {
      query = (init.body as URLSearchParams).get('data') ?? '';
      return json({ elements: [], remark: 'runtime error: timeout' });
    });
    await expect(nearbyOsm('https://example.test/osm', [origin, destination], 6)).rejects.toThrow();
    expect(query).toContain('(around:6000,26.00000,81.00000,26.00000,82.00000)');
    await expect(nearbyOsm('https://example.test/osm', Array(102).fill(origin), 5)).rejects.toThrow();
  });
  it('accepts aligned terrain only', async () => {
    vi.stubGlobal('fetch', async () =>
      json({ status: 'OK', results: [{ elevation: 103, location: { lat: 26, lng: 81 } }] })
    );
    expect(await backupElevation('https://example.test/dem', [[81, 26]])).toEqual([103]);
    expect(await backupElevation('https://example.test/dem', [[81, 26], [81, 26]])).toEqual([103, 103]);
    expect(await backupElevation('https://example.test/dem', [[80, 26]])).toBeNull();
    expect(
      await backupElevation('https://example.test/dem', [
        [81, 26],
        [82, 26],
      ])
    ).toBeNull();
  });
  it('coalesces concurrent lookups, drops failures and enforces byte limits', async () => {
    const work = vi.fn(async () => [1]);
    await Promise.all([coalesce('x', 0, work), coalesce('x', 0, work)]);
    expect(work).toHaveBeenCalledTimes(1);
    await expect(
      coalesce('bad', 50, async () => {
        throw Error('failed');
      })
    ).rejects.toThrow();
    expect(await coalesce('bad', 0, work)).toEqual([1]);
    vi.stubGlobal('fetch', async () => new Response('a'.repeat(2000001)));
    await expect(providerJson(new URL('https://example.test'))).rejects.toThrow('Oversized');
  });
  it('separates Ola leads from CCS2 coverage even when the station database fails', async () => {
    config.OLA_DISCOVERY_ENABLED = 'true';
    config.OLA_MAPS_API_KEY = 'test-only';
    config.OPEN_CHARGE_MAP_API_KEY = '';
    vi.spyOn(routingService, 'calculate').mockResolvedValue({
      route: {
        status: 'READY',
        completedAt: new Date().toISOString(),
        data: canonicalRoute({ geometry: { type: 'LineString', coordinates: line.points } }),
      },
      source: 'CACHE',
      attempts: [],
    });
    vi.spyOn(CorridorFinder, 'fetchCorridorStations').mockRejectedValue(Error('offline'));
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: URL) => {
      urls.push(url.pathname);
      const type = url.searchParams.get('types');
      return json({ status: 'OK', predictions: Array.from({ length: 5 }, (_, i) => ({
        name: type + i, types: [type], lat: 26, lng: 81.1 + i / 10,
      })) });
    });
    const result = await discover({ ...query, destination, connectors: ['CCS2'] });
    expect(result.sources).toContain('Ola Maps');
    expect(result.failedSources).toContain('SafarAI');
    expect(result.items).toEqual([]);
    expect(result.unverifiedPlugs).toHaveLength(10);
    expect(result.unverifiedPlugs?.every((item) =>
      item.unverifiedPlug && item.connectors.length === 0 && item.roadMeters === null
    )).toBe(true);
    expect(result.largestGapKm).toBe(largestGapKm(line, []));
    expect(urls.every((path) => path.endsWith('/nearbysearch'))).toBe(true);
  });
  it('uses the routed line and returns leads even when PostGIS is unavailable', async () => {
    config.OPEN_CHARGE_MAP_API_KEY = 'test-only';
    vi.spyOn(routingService, 'calculate').mockResolvedValue({
      route: {
        status: 'READY',
        completedAt: new Date().toISOString(),
        data: canonicalRoute({ geometry: { type: 'LineString', coordinates: line.points } }),
      },
      source: 'CACHE',
      attempts: [],
    });
    vi.spyOn(CorridorFinder, 'fetchCorridorStations').mockRejectedValue(Error('unavailable'));
    let encoded = '';
    vi.stubGlobal('fetch', async (url: string) => {
      encoded = new URL(url).searchParams.get('polyline') ?? '';
      return json([
        {
          ID: 456,
          DataProviderID: 1,
          DataProvider: {
            ID: 1,
            Title: 'Open Charge Map Contributors',
            License: 'Licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)',
            IsOpenDataLicensed: true,
            IsApprovedImport: true,
          },
          AddressInfo: {
            Title: 'Fixture Station',
            Latitude: 26,
            Longitude: 81.1,
            Country: { ISOCode: 'IN' },
          },
          SubmissionStatusTypeID: 200,
          Connections: [{ ConnectionTypeID: 33, PowerKW: 50, Quantity: 1 }],
        },
      ]);
    });
    const result = await discover({ ...query, destination });
    expect(decodePolyline(encoded)).toEqual(line.points);
    expect(result.items).toMatchObject([
      { name: 'Fixture Station', connectors: ['CCS2'], status: 'UNKNOWN', stationId: null },
    ]);
    expect(result.failedSources).toContain('SafarAI');
    expect(result.sources).toContain('Open Charge Map');
    expect(result.limited).toBe(true);
  });
});

describe('API boundary', () => {
  const app = createApp();
  it('rejects injected routing fields, invalid points and oversized connector lists', async () => {
    for (const payload of [
      { ...query, apiKey: 'wrong' },
      { ...query, origin: { latitude: 0, longitude: 0 } },
      { ...query, connectors: Array(500).fill('CCS2') },
    ]) {
      expect((await request(app).post('/api/v1/stations/discover').send(payload)).status).toBe(400);
    }
  });
  it('distinguishes a failed source from an empty successful response', async () => {
    const read = vi
      .spyOn(stationService, 'listStations')
      .mockRejectedValueOnce(Error('sensitive detail'))
      .mockResolvedValueOnce([]);
    const bad = await request(app).post('/api/v1/stations/discover').send(query);
    expect(bad.headers['cache-control']).toContain('no-store');
    expect(bad.body.data.failedSources).toEqual(['SafarAI']);
    expect(bad.text).not.toContain('sensitive detail');
    expect((await discover(query)).failedSources).toEqual([]);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('denies unsigned reports and validates explicit public access', async () => {
    expect((await request(app).post('/api/v1/stations/reports').send({})).status).toBe(401);
    expect(
      reportStationSchema.safeParse({ ...origin, name: 'Local', publicAccess: false }).success
    ).toBe(false);
  });
  it('stores authenticated suggestions for review, handles a repeat and never publishes a station', async () => {
    vi.spyOn(redis, 'get').mockResolvedValue(null);
    const write = vi
      .spyOn(prisma.stationQuarantineRecord, 'create')
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: 'test',
        })
      );
    const token = jwt.sign(
      { sub: '00000000-0000-4000-8000-000000000001', role: 'TRAVELER' },
      config.JWT_SECRET,
      { expiresIn: 60 }
    );
    for (const name of ['Local Point', 'LOCAL  POINT']) {
      const result = await request(app)
        .post('/api/v1/stations/reports')
        .set('Authorization', 'Bearer ' + token)
        .send({ ...origin, name, publicAccess: true });
      expect(result.status).toBe(202);
      expect(result.body.data).toEqual({ status: 'PENDING_REVIEW' });
    }
    expect(write.mock.calls[0][0].data).toMatchObject({
      rawName: 'Local Point',
      provider: 'community',
      sourceType: 'USER_REPORTED',
    });
    expect(write.mock.calls[0][0].data.dedupKey).toEqual(write.mock.calls[1][0].data.dedupKey);
  });
  it('rejects insecure or incomplete feed configuration without echoing secrets', () => {
    expect(loadConfig({ OCPI_TOKEN: 'secret-partner-value' })).toEqual({
      success: false,
      message: expect.not.stringContaining('secret-partner-value'),
    });
    expect(loadConfig({ OSM_OVERPASS_URL: 'http://example.test' }).success).toBe(false);
    expect(
      loadConfig({ ELEVATION_FALLBACK_URL: 'https://example.test/api?secret=1' }).success
    ).toBe(false);
    expect(loadConfig({ CHARGING_SYNC_ENABLED: 'true' }).success).toBe(false);
  });
  it('returns a distance preview without assuming a duration', async () => {
    const result = await request(app)
      .post('/api/v1/routes/estimate')
      .send({ kind: 'preview', origin, destination });
    expect(result.body.data).toEqual({ roughDistanceKm: 125 });
  });
  it('calculates consumption and price on the server', async () => {
    const result = await request(app)
      .post('/api/v1/routes/estimate')
      .send({ kind: 'cost', mode: 'EV', km: 100, efficiency: '16', price: '10' });
    expect(result.body.data).toEqual({ quantity: 16, costInr: 160 });
  });
});
