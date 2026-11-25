import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { CorridorPlaceDtoSchema, CorridorSafetyReportSchema } from '@safarai/types';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { placesService } from '../services/places.service.js';
import { safetyService } from '../services/safety.service.js';
import { copilotService } from '../services/copilot.service.js';
import { corridorSeedSourcesEnabled } from './corridor-sources.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-G4 (D1): no verified places or safety source exists. Outside demo mode (always in production) the
// endpoints answer 503 and nothing consumes the seed records; in explicit demo mode every record is
// labelled DEMO_SEED and carries no unsupported safety, contact or verification claim.

const query = 'originLat=19.076&originLng=72.8777&destLat=18.5204&destLng=73.8567&maxDetourKm=25';
const SEEDED = { latitude: 18.7845, longitude: 73.3752 }; // Mumbai-Pune: seed records nearby
const UNSUPPORTED_CLAIMS = /Verified safe|nighttime driving|"phone"|verifiedReportsCount|overallSafetyScore|safetyLevel|nightTravel|"factors"|isOpen24Hours|hasCctv|hasWomenDesk|24\/7 Highway Police|Clean Restrooms|corridorName/;

const configuredDemoMode = config.DEMO_MODE;
let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  config.DEMO_MODE = configuredDemoMode;
  vi.restoreAllMocks();
});

describe('production mode (DEMO_MODE=false)', () => {
  it('is the default test configuration', () => {
    expect(config.DEMO_MODE).toBe(false);
    expect(corridorSeedSourcesEnabled()).toBe(false);
  });

  it('GET /places/corridor answers 503 PLACES_PROVIDER_UNAVAILABLE and reads no seed record', async () => {
    const find = vi.spyOn(placesService, 'findCorridorPlaces');

    const res = await request(app).get(`/api/v1/places/corridor?${query}`);

    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({ code: 'PLACES_PROVIDER_UNAVAILABLE' });
    expect(res.body.error.message).toMatch(/No verified places source/);
    expect(res.body.data).toBeUndefined();
    expect(find).not.toHaveBeenCalled();
  });

  it('GET /safety/corridor answers 503 SAFETY_SOURCE_UNAVAILABLE, points to 112, and reads no seed record', async () => {
    const report = vi.spyOn(safetyService, 'getCorridorSafetyReport');

    const res = await request(app).get(`/api/v1/safety/corridor?${query}`);

    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({ code: 'SAFETY_SOURCE_UNAVAILABLE' });
    expect(res.body.error.message).toMatch(/112/);
    expect(JSON.stringify(res.body)).not.toMatch(/safetyScore|nightTravelSafe|Verified safe|safeHavens/);
    expect(report).not.toHaveBeenCalled();
  });

  it('validation still runs first: a malformed query is 400, not 503', async () => {
    expect((await request(app).get('/api/v1/places/corridor?originLat=abc')).status).toBe(400);
  });

  it('the national helplines stay available separately (GET /sos/helplines)', async () => {
    const res = await request(app).get('/api/v1/sos/helplines');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        name: 'National Emergency Number',
        number: '112',
        description: 'Police, fire and ambulance',
        iconType: 'POLICE',
      },
      {
        name: 'NHAI Highway Helpline',
        number: '1033',
        description: 'Assistance on NHAI tolled National Highways',
        iconType: 'HIGHWAY',
      },
    ]);
  });

  it('Copilot looks up no seed record: no places, advisories or safe havens', async () => {
    const find = vi.spyOn(placesService, 'findCorridorPlaces');
    const report = vi.spyOn(safetyService, 'getCorridorSafetyReport');

    const context = await copilotService.getCorridorContext(SEEDED, 'EV', 55);
    const restroom = await copilotService.processQuery({ query: 'Where is the nearest restroom?', language: 'en', currentLocation: SEEDED, vehicleMode: 'EV' });
    const safety = await copilotService.processQuery({ query: 'Any scam warnings here?', language: 'en', currentLocation: SEEDED, vehicleMode: 'EV' });

    expect(context).toMatchObject({ nearbyPlaces: [], scamAlerts: [], safeHavens: [] });
    expect(find).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
    expect(restroom.answer).toBe('SafarAI has no restroom records for this area.');
    expect(safety.answer).toBe('SafarAI has no advisory records for this area. This does not mean the area is safe.');
  });
});

describe('explicit demo mode (DEMO_MODE=true)', () => {
  it('GET /safety/corridor serves demo records only, labelled, with no unsupported claim', async () => {
    config.DEMO_MODE = true;

    const res = await request(app).get(`/api/v1/safety/corridor?${query}`);

    expect(res.status).toBe(200);
    expect(CorridorSafetyReportSchema.safeParse(res.body.data).success).toBe(true);
    expect(res.body.data.dataOrigin).toBe('DEMO_SEED');
    expect(res.body.data.safeHavens.length).toBeGreaterThan(0);
    expect(res.body.data.scamAlerts.length).toBeGreaterThan(0);
    for (const record of [...res.body.data.safeHavens, ...res.body.data.scamAlerts]) {
      expect(record.dataOrigin).toBe('DEMO_SEED');
    }
    expect(JSON.stringify(res.body)).not.toMatch(UNSUPPORTED_CLAIMS);
    // The helplines are the national numbers, not seed contacts (DEC-071: 112 and NHAI 1033 only).
    expect(res.body.data.emergencyHelplines.map((h: { number: string }) => h.number)).toEqual(['112', '1033']);
  });

  it('GET /places/corridor serves demo places only, each labelled DEMO_SEED and strictly shaped', async () => {
    config.DEMO_MODE = true;

    const res = await request(app).get(`/api/v1/places/corridor?${query}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const place of res.body.data) {
      expect(place.dataOrigin).toBe('DEMO_SEED');
      expect(CorridorPlaceDtoSchema.safeParse(place).success).toBe(true);
    }
  });

  it('an unlabelled place or a safety report with a removed field fails the strict contracts', () => {
    const report = { dataOrigin: 'DEMO_SEED', safeHavens: [], scamAlerts: [], emergencyHelplines: [] };
    expect(CorridorSafetyReportSchema.safeParse(report).success).toBe(true);
    expect(CorridorSafetyReportSchema.safeParse({ ...report, overallSafetyScore: 90 }).success).toBe(false);
    expect(CorridorSafetyReportSchema.safeParse({ ...report, dataOrigin: 'VERIFIED' }).success).toBe(false);
  });
});
