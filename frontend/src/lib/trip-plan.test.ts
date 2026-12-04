import { describe, expect, it } from 'vitest';
import type { TripIntentResponse } from '@safarai/types';
import { ApiError } from './api-client';
import { shouldRetryQuery } from './query-retry';
import { eligibleLiveTripHref } from './trip-navigation';
import {
  EMPTY_CONDITIONS_DRAFT,
  conditionsFromParams,
  conditionsToDraft,
  conditionsToParams,
  editPlanHref,
  isTripPlanId,
  loadTripConditions,
  parseConditions,
  routeCalculateRequest,
  routeFailureMessage,
  routePlanRequest,
  saveTripConditions,
  tripResultsHref,
  type TripConditions,
} from './trip-plan';

const ID = 'intent_3fe42bbf-e154-4a1f-a414-db52dfefbd34';

// Regression (browser QA 2026-11-01): every 404 on GET /trips/intent/:id was sent twice (default retry: 1).
describe('query retry policy (DEC-064)', () => {
  it('retries only a network failure or a server error, once', () => {
    expect(shouldRetryQuery(0, new ApiError('NETWORK_ERROR', 0, 'x'))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError('SERVER', 503, 'x'))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError('SERVER', 503, 'x'))).toBe(false);
  });

  it('never retries a 4xx or a non-API error', () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429]) expect(shouldRetryQuery(0, new ApiError('X', status, 'x'))).toBe(false);
    expect(shouldRetryQuery(0, new Error('page code'))).toBe(false);
    expect(shouldRetryQuery(0, 'string')).toBe(false);
  });
});

// Regression (QA 2026-11-01): the header offered "Live trip" for an expired plan.
describe('live trip eligibility (DEC-064)', () => {
  const trip = { originName: 'Pune', destinationName: 'Nashik', originCoords: [18.52, 73.85] as [number, number], destCoords: [20, 73.79] as [number, number], tripId: ID };
  it('links only to a plan the backend confirmed', () => {
    expect(eligibleLiveTripHref(trip, 'AVAILABLE')).toMatch(new RegExp(`^/trips/${ID}/live\\?`));
    for (const status of ['EXPIRED', 'CHECKING', 'UNKNOWN', 'NONE'] as const) expect(eligibleLiveTripHref(trip, status)).toBeNull();
    expect(eligibleLiveTripHref(null, 'AVAILABLE')).toBeNull();
  });
});

const filled = { ...EMPTY_CONDITIONS_DRAFT, ambientTemperatureC: '28', hvacActive: true, targetCabinTempC: '22', payloadKg: '150' };

describe('trip conditions (DEC-065)', () => {
  it('requires temperature, an air-conditioning choice, cabin temperature when on, and load — nothing defaulted', () => {
    const r = parseConditions(EMPTY_CONDITIONS_DRAFT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['ambientTemperatureC', 'hvacActive', 'payloadKg']);
    const noCabin = parseConditions({ ...filled, targetCabinTempC: '' });
    expect(noCabin.ok).toBe(false);
    if (!noCabin.ok) expect(Object.keys(noCabin.errors)).toEqual(['targetCabinTempC']);
  });

  it('accepts complete input; optional values stay null when empty', () => {
    const r = parseConditions(filled);
    expect(r).toEqual({
      ok: true,
      conditions: { ambientTemperatureC: 28, hvacActive: true, targetCabinTempC: 22, payloadKg: 150, supportedConnectors: [], consumptionKwhPerKm: null, reservePercent: null },
    });
    const off = parseConditions({ ...filled, hvacActive: false, targetCabinTempC: '24' });
    expect(off.ok && off.conditions.targetCabinTempC).toBeNull();
  });

  it('rejects out-of-range values', () => {
    for (const patch of [{ ambientTemperatureC: '61' }, { payloadKg: '-1' }, { targetCabinTempC: '35' }, { reservePercent: '40' }, { consumptionKwhPer100Km: '200' }]) {
      expect(parseConditions({ ...filled, ...patch }).ok).toBe(false);
    }
  });

  it('converts typed kWh/100 km to the API unit and back', () => {
    const r = parseConditions({ ...filled, consumptionKwhPer100Km: '14.5' });
    expect(r.ok && r.conditions.consumptionKwhPerKm).toBe(0.145);
    if (r.ok) expect(conditionsToDraft(r.conditions).consumptionKwhPer100Km).toBe('14.5');
  });

  it('round-trips through the results URL and rejects tampered values', () => {
    const c: TripConditions = { ambientTemperatureC: 28, hvacActive: true, targetCabinTempC: 22, payloadKg: 150, supportedConnectors: ['CCS2', 'TYPE2'], consumptionKwhPerKm: 0.16, reservePercent: 20 };
    expect(conditionsFromParams(conditionsToParams(c))).toEqual(c);
    expect(conditionsToParams({ ...c, hvacActive: false, targetCabinTempC: null }).get('ac')).toBe('off');
    expect(conditionsFromParams(new URLSearchParams('t=28&ac=22&kg=150&c=CCS2,PLUTONIUM'))).toBeNull();
    expect(conditionsFromParams(new URLSearchParams('t=28&kg=150'))).toBeNull();
    expect(conditionsFromParams(new URLSearchParams('t=900&ac=off&kg=150'))).toBeNull();
    expect(conditionsFromParams(new URLSearchParams('t=28&ac=99&kg=150'))).toBeNull();
  });

  it('builds the results and edit links', () => {
    expect(tripResultsHref(ID, null)).toBe(`/trips/${ID}`);
    expect(tripResultsHref(ID, { ambientTemperatureC: 28, hvacActive: false, targetCabinTempC: null, payloadKg: 80, supportedConnectors: [], consumptionKwhPerKm: null, reservePercent: null })).toBe(`/trips/${ID}?t=28&ac=off&kg=80`);
    expect(editPlanHref(ID)).toBe(`/trips/plan?session=${ID}`);
  });

  it('keeps conditions per plan on the device, at most ten', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const c = parseConditions(filled);
    if (!c.ok) throw new Error('fixture');
    for (let i = 0; i < 12; i++) saveTripConditions(storage, `s${i}`, c.conditions);
    expect(loadTripConditions(storage, 's0')).toBeNull();
    expect(loadTripConditions(storage, 's11')).toEqual(c.conditions);
    expect(loadTripConditions({ getItem: () => 'not json' }, 's11')).toBeNull();
  });
});

describe('trip plan ids', () => {
  it('accepts only backend intent session ids', () => {
    expect(isTripPlanId(ID)).toBe(true);
    for (const bad of ['demo', 'intent_123', 'abc', '', null, undefined, `${ID}/x`, '../intent']) expect(isTripPlanId(bad)).toBe(false);
  });
});

const evIntent: TripIntentResponse['intent'] = {
  mode: 'EV',
  origin: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
  destination: { name: 'Nashik', latitude: 19.99, longitude: 73.79 },
  startDate: '2026-11-02',
  durationDays: 1,
  groupType: 'COUPLE',
  travelerCount: 2,
  budgetTier: 'BALANCED',
  dietaryPreferences: ['LOCAL_FLAVORS'],
  interests: ['NATURE'],
  evParams: { vehicleModel: 'QA EV', batteryCapacityKwh: 30.2, startingSocPercent: 80, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' },
};

describe('requests from the stored plan', () => {
  it('route plan: the intent vehicle facts and exactly the typed conditions', () => {
    const c = parseConditions({ ...filled, supportedConnectors: ['CCS2'] });
    if (!c.ok) throw new Error('fixture');
    expect(routePlanRequest(evIntent, c.conditions)).toEqual({
      origin: { latitude: 18.52, longitude: 73.85, name: 'Pune' },
      destination: { latitude: 19.99, longitude: 73.79, name: 'Nashik' },
      currentSocPercent: 80,
      batteryCapacityKwh: 30.2,
      supportedConnectors: ['CCS2'],
      ambientTemperatureC: 28,
      hvacActive: true,
      targetCabinTempC: 22,
      payloadKg: 150,
    });
  });

  it('no route plan for a non-EV intent or an EV intent without its facts', () => {
    const c = parseConditions(filled);
    if (!c.ok) throw new Error('fixture');
    expect(routePlanRequest({ ...evIntent, mode: 'PETROL', evParams: undefined }, c.conditions)).toBeNull();
    expect(routePlanRequest({ ...evIntent, evParams: undefined }, c.conditions)).toBeNull();
  });

  it('route calculate carries names and coordinates only', () => {
    expect(routeCalculateRequest(evIntent)).toEqual({ origin: evIntent.origin, destination: evIntent.destination });
  });

  it('maps canonical route errors to plain messages', () => {
    expect(routeFailureMessage(new ApiError('NO_ROUTE_FOUND', 422, 'x'))).toMatch(/No drivable route/);
    expect(routeFailureMessage(new ApiError('ROUTE_PROVIDER_UNAVAILABLE', 503, 'x'))).toMatch(/temporarily unavailable/);
    expect(routeFailureMessage(new ApiError('OTHER', 500, 'Server said so'))).toBe('Server said so');
  });
});
