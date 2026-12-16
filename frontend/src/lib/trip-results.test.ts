import { describe, expect, it } from 'vitest';
import type { RoutePlanResponse, RouteResult, TripIntentResponse } from '@safarai/types';
import { TripPlanUnavailableError } from './trip-session';
import { estimatedChargingNeeded, formatItineraryDate, itineraryDayFacts, itineraryNotices, itineraryRequest, routeProvenanceText, routeProviderName, routeTitle, tripFacts, vehicleInputRows } from './trip-results';

const route = {
  provider: 'ola-maps',
  servedFrom: 'CACHE',
  distanceMeters: 214337,
  durationSeconds: 14278,
  provenance: { fetchedAt: '2026-11-01T18:34:50.449Z' },
} as unknown as RouteResult;

const plan = (patch: Partial<RoutePlanResponse> = {}) =>
  ({
    totalDistanceKm: 214.34,
    totalDurationMinutes: 238,
    netEnergyConsumedKwh: 35.8,
    projectedArrivalSocPercent: 0,
    energyAssessment: { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' },
    ...patch,
  }) as unknown as RoutePlanResponse;

describe('trip facts', () => {
  it('uses the route plan for an EV trip; a floored 0 % arrival means the battery runs out', () => {
    expect(tripFacts(plan(), {distanceKm:214.34,durationMinutes:238})).toEqual({ distanceKm: 214.34, durationMinutes: 238, arrival: { kind: 'RUNS_OUT' }, energyKwh: 35.8, chargingRequirement: 'REQUIRED' });
    expect(tripFacts(plan({ projectedArrivalSocPercent: 42 }), null)?.arrival).toEqual({ kind: 'ESTIMATE', percent: 42 });
  });

  it('distinguishes estimated charging need from a confirmed plan when terrain is missing', () => {
    const energyAssessment = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' } as const;
    expect(estimatedChargingNeeded(plan({ energyAssessment, projectedArrivalSocPercent: 0 }))).toBe(true);
    expect(estimatedChargingNeeded(plan({ energyAssessment, projectedArrivalSocPercent: 15, belowReserveEstimate: true }))).toBe(true);
    expect(estimatedChargingNeeded(plan({ energyAssessment, projectedArrivalSocPercent: 80, belowReserveEstimate: false }))).toBe(false);
    expect(estimatedChargingNeeded(plan())).toBe(false);
    expect(estimatedChargingNeeded(null)).toBe(false);
  });

  it('treats the charging decision as unknown without terrain', () => {
    expect(tripFacts(plan({ energyAssessment: { terrain: 'NOT_MODELLED', chargingRequirement: 'NOT_REQUIRED' } as never }), null)?.chargingRequirement).toBe('UNKNOWN');
  });

  it('uses the provider route alone for a trip without an energy plan, with no battery figures', () => {
    expect(tripFacts(null, {distanceKm:214.34,durationMinutes:238})).toEqual({ distanceKm: 214.34, durationMinutes: 238, arrival: null, energyKwh: null, chargingRequirement: null });
    expect(tripFacts(null, null)).toBeNull();
  });
});

describe('route provenance', () => {
  it('names the provider and how the route was served', () => {
    expect(routeProviderName('ola-maps')).toBe('Ola Maps');
    expect(routeProviderName('osrm')).toBe('OSRM');
    expect(routeProviderName('other')).toBe('other');
    expect(routeProvenanceText(route)).toMatch(/^Route by Ola Maps · fetched .+ · from cache$/);
    expect(routeProvenanceText({ ...route, servedFrom: 'LIVE' } as RouteResult)).not.toMatch(/cache/);
  });
});

describe('vehicle input rows', () => {
  it('labels the traveler’s facts apart from assumptions and estimates', () => {
    const rows = vehicleInputRows({
      startingSocPercent: { value: 80, source: 'USER_PROVIDED' },
      ratedCapacityKwh: { value: 30.2, source: 'SAVED_VEHICLE' },
      usableCapacityKwh: { value: 27.78, source: 'PLANNING_ASSUMPTION', usableFraction: 0.92 },
      consumptionKwhPerKm: { value: 0.145, source: 'PLANNING_ESTIMATE' },
    });
    expect(rows.map((r) => [r.value, r.source, r.assumed])).toEqual([
      ['80 %', 'You entered', false],
      ['30.2 kWh', 'Saved vehicle', false],
      ['27.78 kWh', 'Planning assumption (92 % of rated)', true],
      ['14.5 kWh/100 km', 'General estimate', true],
    ]);
  });
});

describe('itinerary request', () => {
  const intent: TripIntentResponse['intent'] = {
    mode: 'EV',
    origin: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
    destination: { name: 'Nashik', latitude: 19.99, longitude: 73.79 },
    startDate: '2026-11-02',
    durationDays: 2,
    groupType: 'COUPLE',
    travelerCount: 2,
    budgetTier: 'BALANCED',
    dietaryPreferences: ['LOCAL_FLAVORS'],
    interests: ['NATURE'],
    evParams: { vehicleModel: 'QA EV', batteryCapacityKwh: 30.2, startingSocPercent: 80, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' },
  };

  it('sends the intent’s own values and EV facts', () => {
    expect(itineraryRequest('intent_x', intent)).toMatchObject({ intentSessionId: 'intent_x', durationDays: 2, batteryCapacityKwh: 30.2, startingSocPercent: 80 });
    expect(routeTitle(intent)).toBe('Pune to Nashik');
  });

  it('refuses an EV intent without its facts and needs none for petrol', () => {
    expect(() => itineraryRequest('intent_x', { ...intent, evParams: undefined })).toThrow(TripPlanUnavailableError);
    expect(itineraryRequest('intent_x', { ...intent, mode: 'PETROL', evParams: undefined })).not.toHaveProperty('batteryCapacityKwh');
  });
});

describe('day-by-day plan view (DEC-072)', () => {
  const evIntent = {
    mode: 'EV',
    origin: { name: 'Kolkata', latitude: 22.57, longitude: 88.36 },
    destination: { name: 'Siliguri', latitude: 26.73, longitude: 88.4 },
    startDate: '2026-11-20',
    durationDays: 2,
    groupType: 'COUPLE',
    travelerCount: 2,
    budgetTier: 'BALANCED',
    dietaryPreferences: ['ANY'],
    interests: ['NATURE'],
    evParams: { vehicleModel: 'Test EV', batteryCapacityKwh: 40, startingSocPercent: 80, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' },
  } as const;
  const conditions = { ambientTemperatureC: 38, hvacActive: true, targetCabinTempC: 24, payloadKg: 300, supportedConnectors: ['CCS2'], consumptionKwhPerKm: 0.17, reservePercent: 20 } as const;

  it('sends the conditions the traveler entered, so the plan matches the energy result on the page (regression)', () => {
    const body = itineraryRequest('intent_x', evIntent as never, conditions as never);
    expect(body.drivingConditions).toEqual({ ambientTemperatureC: 38, hvacActive: true, targetCabinTempC: 24, payloadKg: 300, baseConsumptionKwhKm: 0.17, safetyMarginPercent: 20 });
    expect(body.supportedConnectors).toEqual(['CCS2']);
  });

  it('sends no conditions when none were entered, and none for a petrol trip', () => {
    expect(itineraryRequest('intent_x', evIntent as never)).not.toHaveProperty('drivingConditions');
    expect(itineraryRequest('intent_x', { ...evIntent, mode: 'PETROL', evParams: undefined } as never, conditions as never)).not.toHaveProperty('drivingConditions');
  });

  it('formats a calendar date without shifting it by the device time zone', () => {
    expect(formatItineraryDate('2026-11-20')).toContain('20');
    expect(formatItineraryDate('2026-11-20')).toContain('Nov');
    expect(formatItineraryDate('nonsense')).toBe('nonsense');
  });

  it('shows each day its own distance, drive time and stretch of route (regression: these were never rendered)', () => {
    const point = { name: null, roadName: null, coordinates: { latitude: 1, longitude: 1 } };
    const driving = { kind: 'DRIVING' as const, startKm: 280, endKm: 590, start: point, end: point, roads: ['NH 12', 'NH 27'] as string[], endsNextDay: false };
    expect(itineraryDayFacts({ distanceKm: 310, estimatedDriveTimeMinutes: 365, segment: driving })).toBe('310 km · 6h 5m driving · route km 280 to 590 · NH 12, NH 27');
    expect(itineraryDayFacts({ distanceKm: 0, estimatedDriveTimeMinutes: 0, segment: { ...driving, kind: 'NO_DRIVING' as const, roads: [] } })).toBe('No driving');
    expect(itineraryDayFacts({ distanceKm: 75, estimatedDriveTimeMinutes: 75 })).toBeNull();
  });

  describe('notices', () => {
    const base = {
      mode: 'EV',
      days: [],
      chargingNotice: { sectionStatus: 'READY', outcome: 'NOT_REQUIRED', issueCode: null, chargingRequirement: 'NOT_REQUIRED', vehicleInputsConfirmed: true },
    };
    const notices = (patch: object) => itineraryNotices({ ...base, ...patch } as never).map((n) => n.text);

    it('warns of a day too long for one day and says how many days to plan', () => {
      const text = notices({ pace: { status: 'EXCESSIVE', longestDayDriveMinutes: 690, drivingDays: 1, noDrivingDays: 0, suggestedMinimumDays: 2 } }).join(' ');
      expect(text).toContain('11h 30m');
      expect(text).toContain('at least 2 days');
    });

    it('explains days without driving', () => {
      const text = notices({ pace: { status: 'COMFORTABLE', longestDayDriveMinutes: 150, drivingDays: 1, noDrivingDays: 2, suggestedMinimumDays: 1 } }).join(' ');
      expect(text).toContain('1 driving day');
      expect(text).toContain('2 of your days have no driving');
    });

    it('says plainly when no places data exists, and names none', () => {
      expect(notices({ placesSource: 'UNAVAILABLE' }).join(' ')).toContain('no verified source of restaurants, hotels or sights');
      expect(notices({ placesSource: 'DEMO_SEED' }).join(' ')).not.toContain('no verified source');
    });

    it('says when stops are missing because conditions are, or because none could be planned', () => {
      expect(notices({ chargingNotice: { ...base.chargingNotice, vehicleInputsConfirmed: false } }).join(' ')).toContain('driving conditions were not entered');
      expect(notices({ chargingNotice: { ...base.chargingNotice, chargingRequirement: 'REQUIRED' } }).join(' ')).toContain('no charging stop could be placed');
    });

    it('says when elevation data left the need for charging unconfirmed (seen with the real provider returning 503)', () => {
      const text = notices({ chargingNotice: { sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'DEPENDENCY_UNAVAILABLE', chargingRequirement: 'UNKNOWN', vehicleInputsConfirmed: true } }).join(' ');
      expect(text).toContain('No charging stops were added because elevation data was unavailable');
    });

    it('says no charging is missing for a petrol trip', () => {
      expect(notices({ mode: 'PETROL', chargingNotice: { ...base.chargingNotice, vehicleInputsConfirmed: null, chargingRequirement: null } }).join(' ')).not.toMatch(/charging/i);
    });

    it('labels an assumed departure time, and the estimate behind every time', () => {
      expect(notices({ departure: { time: '08:00', source: 'PLANNING_ASSUMPTION' } }).join(' ')).toContain('8:00 AM, because no departure time was entered');
      const stated = notices({ departure: { time: '14:30', source: 'USER_PROVIDED' } }).join(' ');
      expect(stated).toContain('2:30 PM');
      expect(stated).not.toContain('because no departure time');
      expect(stated).toContain('without traffic');
    });
  });
});
