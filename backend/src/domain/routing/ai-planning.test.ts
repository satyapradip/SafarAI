import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TripItineraryResponseSchema,
  PlanItineraryInput,
  chargingPlanSchema,
  type ChargingSection,
  type RouteResult,
  type TripItineraryResponse,
} from '@safarai/types';
import { AiPlanningService, aiPlanningService } from '../../services/ai-planning.service.js';
import { planChargingSection } from './charging-section.js';
import { PlacesService, placesService, toCorridorPlace } from '../../services/places.service.js';
import { weatherService, CorridorWeatherReport } from '../../services/weather.service.js';
import { ResilientRoutingProvider, ResilientRouteOutput } from './resilient-routing-provider.js';
import { CorridorFinder } from './corridor-finder.js';
import { RangePredictor } from '../prediction/range-predictor.js';
import { AppError } from '../../middleware/error.middleware.js';
import { config } from '../../config/index.js';
import { stationRepository, type StationRow } from '../../repositories/index.js';
import { HIGHWAY_PLACES_SEED } from '../../db/seed-places.js';
import { canonicalRoute } from '../../providers/routing/__fixtures__/routing.js';

// The section builder runs for real unless a test substitutes its result (the service seam). Known
// connector compatibility does not exist yet (DEC-049), so planned stops reach the itinerary only here.
vi.mock('./charging-section.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./charging-section.js')>();
  return { ...actual, planChargingSection: vi.fn(actual.planChargingSection) };
});

/** A planned stop for the seam (test data). `cost: null` = unknown tariff and cost. */
interface StopSpec {
  stationId: string;
  stationName: string;
  latitude: number;
  longitude: number;
  arrivalSocPercent: number;
  chargeMinutes: number;
  cost: number | null;
  routeKm: number;
}
const NO_REJECTIONS = { incompatibleConnector: 0, unreachableWithReserve: 0, missingPowerData: 0, missingConnectorData: 0 };

/** A canonical READY STOPS_PLANNED section for the baseline policy (15% reserve, 70% charging target). */
function stopsSection(specs: StopSpec[]): ChargingSection {
  return {
    status: 'READY',
    completedAt: '2026-10-13T10:00:00.000Z',
    data: chargingPlanSchema.parse({
      outcome: 'STOPS_PLANNED',
      vehicleCompatibility: { status: 'KNOWN', supportedConnectors: ['CCS2'], source: 'VEHICLE_PROFILE' },
      stops: specs.map((spec, i) => ({
        stationId: spec.stationId,
        stationName: spec.stationName,
        networkName: 'Fixture Network',
        location: { latitude: spec.latitude, longitude: spec.longitude },
        routeDistanceMeters: spec.routeKm * 1000,
        distanceFromRouteMeters: 1200,
        detourDistanceMeters: null,
        detourDurationSeconds: null,
        stationConnectorTypes: ['CCS2'],
        stationPowerKw: 60,
        tariff: spec.cost === null ? null : { perKwh: 18, currency: 'INR' },
        availability: { state: 'UNKNOWN', availableCount: null, totalCount: null, freshness: 'UNKNOWN', provenance: null },
        bookingCapability: 'UNKNOWN',
        reachability: { reachableWithReserve: true, arrivalMarginPercent: spec.arrivalSocPercent - 15 },
        arrivalSocPercent: { value: spec.arrivalSocPercent, lower: null, upper: null },
        rankingReasons: ['REACHABLE_WITH_RESERVE'],
        provenance: { sourceType: 'USER_REPORTED', sourceName: 'unit-test-fixture', fetchedAt: '2026-10-13T10:00:00.000Z' },
        compatibility: 'COMPATIBLE',
        connectorType: 'CCS2',
        sequence: i + 1,
        departureSocPercent: 70,
        estimatedChargeSeconds: { value: spec.chargeMinutes * 60, lower: spec.chargeMinutes * 48, upper: null },
        effectivePowerKw: null,
        estimatedCost:
          spec.cost === null ? null : { amount: { value: spec.cost, lower: null, upper: null }, currency: 'INR' },
      })),
      finalArrivalSocPercent: { value: 30, lower: null, upper: null },
      rejected: NO_REJECTIONS,
    }),
  };
}
const withPlannedStops = (specs: StopSpec[]) => vi.mocked(planChargingSection).mockResolvedValue(stopsSection(specs));

/** A station near the start of the route fixture, as stored (USER_REPORTED, never verified; test data). */
const CANDIDATE_ID = '00000000-0000-4000-8000-0000000000cc';
const candidateRow = (): StationRow =>
  ({
    id: CANDIDATE_ID,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: 'Candidate Fixture Station',
    networkName: 'Fixture Network',
    address: 'test fixture',
    // On the first route edge, 10% of the way from the origin to the midpoint.
    latitude: 19.0391,
    longitude: 72.9119,
    location: null,
    maxPowerKw: 60,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: new Date('2026-10-13T10:00:00.000Z'),
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: new Date('2026-10-13T10:00:00.000Z'),
    updatedAt: new Date('2026-10-13T10:00:00.000Z'),
    connectors: [
      {
        id: '00000000-0000-4000-8000-0000000000cd',
        stationId: CANDIDATE_ID,
        connectorType: 'CCS2',
        powerKw: 60,
        tariffPerKwh: null,
        quantity: null,
        sourceType: 'USER_REPORTED',
        sourceName: 'unit-test-fixture',
        fetchedAt: new Date('2026-10-13T10:00:00.000Z'),
        sourceUpdatedAt: null,
        createdAt: new Date('2026-10-13T10:00:00.000Z'),
        updatedAt: new Date('2026-10-13T10:00:00.000Z'),
      },
    ],
    availabilities: [],
    reviews: [],
  }) as unknown as StationRow;

/** Canonical provider route with steps (test data). */
const providerRoute: RouteResult = canonicalRoute({
  legs: [
    {
      distanceMeters: 150_000,
      durationSeconds: 9_000,
      steps: [
        { distanceMeters: 75_000, durationSeconds: 4_500, location: [72.8688, 19.0657], maneuver: { type: 'DEPART', modifier: null }, instruction: 'Head east', roadName: 'Test Expressway' },
        { distanceMeters: 75_000, durationSeconds: 4_500, location: [73.3, 18.8], maneuver: { type: 'TURN', modifier: 'SLIGHT_RIGHT' }, instruction: null, roadName: null },
        { distanceMeters: 0, durationSeconds: 0, location: [73.7389, 18.5913], maneuver: { type: 'FORK', modifier: 'LEFT' }, instruction: 'Keep left', roadName: null },
      ],
    },
  ],
});

/** Provider-shaped route fixture (test data). */
const routeFixture: ResilientRouteOutput = {
  route: providerRoute,
  totalDistanceKm: 150,
  totalDurationMinutes: 150,
  coordinates: [
    [72.8688, 19.0657],
    [73.3, 18.8],
    [73.7389, 18.5913],
  ],
  steps: [
    {
      distanceKm: 75,
      durationMinutes: 75,
      averageSpeedKmh: 60,
      startElevationMeters: 10,
      endElevationMeters: 600,
      startCoordinate: [72.8688, 19.0657],
      endCoordinate: [73.3, 18.8],
    },
    {
      distanceKm: 75,
      durationMinutes: 75,
      averageSpeedKmh: 60,
      startElevationMeters: 600,
      endElevationMeters: 560,
      startCoordinate: [73.3, 18.8],
      endCoordinate: [73.7389, 18.5913],
    },
  ],
  elevationAvailable: true,
  tierUsed: 'LIVE_API',
};

const weatherUnavailable: CorridorWeatherReport = { status: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' };

const evRequest: PlanItineraryInput = {
  origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
  destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
  mode: 'EV',
  durationDays: 2,
  travelerCount: 2,
  budgetTier: 'BALANCED',
  dietaryPreferences: ['PURE_VEG'],
  interests: ['NATURE', 'FOOD'],
  batteryCapacityKwh: 40.5,
  startingSocPercent: 85,
};

const FABRICATION_MARKERS = [
  'dyn-',
  'Tata Power',
  'Jio-bp',
  'Statiq',
  'Zeon',
  'Corridor Hub',
  'Verified Highway Heritage Resort',
  'Midway Stay Point',
  'Glasshouse',
  'Hotel & Trailhead',
];

let routeSpy: ReturnType<typeof vi.spyOn>;
const configuredGeminiKey = config.GEMINI_API_KEY;

beforeEach(() => {
  // Hermetic: the deterministic planner path, never a live Gemini call from a developer's .env.
  config.GEMINI_API_KEY = '';
  routeSpy = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeFixture);
  // A successful, empty station query: the real charging planner runs on it.
  vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue([]);
  vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([]);
  vi.spyOn(placesService, 'findCorridorPlaces').mockReturnValue([]);
  vi.spyOn(weatherService, 'getCorridorWeather').mockResolvedValue(weatherUnavailable);
});

afterEach(() => {
  config.GEMINI_API_KEY = configuredGeminiKey;
  vi.restoreAllMocks();
});

describe('AiPlanningService containment (no fabricated production data)', () => {
  it('produces a schema-valid itinerary with no invented stations, places or weather when none are known', async () => {
    const plan = await aiPlanningService.planItinerary(evRequest);

    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
    expect(plan.days).toHaveLength(2);

    const items = plan.days.flatMap((d) => d.items);
    const types = new Set(items.map((i) => i.type));
    for (const t of ['CHARGING_STOP', 'FOOD_STOP', 'ATTRACTION', 'HOTEL_CHECKIN', 'WEATHER_SWAP'] as const) {
      expect(types.has(t)).toBe(false);
    }
    // Day 2 has no known overnight stay, so no invented "hotel" departure point.
    expect(plan.days[1].items.some((i) => i.type === 'DEPARTURE')).toBe(false);

    // Weather unknown stays unknown.
    expect(plan.weatherOverview).toBe('Weather data unavailable');
    for (const day of plan.days) expect(day.weatherSummary).toBeUndefined();
    for (const item of items) expect(item.weather).toBeUndefined();

    const serialized = JSON.stringify(plan);
    for (const marker of FABRICATION_MARKERS) expect(serialized).not.toContain(marker);
  });

  it('renders a planned stop from the charging section unchanged, without invented amenities', async () => {
    withPlannedStops([
      {
        stationId: '00000000-0000-4000-8000-0000000000aa',
        stationName: 'Fixture Station',
        latitude: 18.8,
        longitude: 73.3,
        arrivalSocPercent: 22,
        chargeMinutes: 40,
        cost: 412,
        routeKm: 80,
      },
    ]);

    const plan = await aiPlanningService.planItinerary(evRequest);
    const charge = plan.days.flatMap((d) => d.items).find((i) => i.type === 'CHARGING_STOP');

    expect(charge).toBeDefined();
    expect(charge?.locationName).toBe('Fixture Station');
    expect(charge?.estimatedCost).toBe(412);
    expect(charge?.socExpectedPercent).toBe(70);
    expect(charge?.amenities).toEqual(['EV_CHARGING']);
    expect(charge?.description).not.toMatch(/verified|restroom/i);
    expect(plan.charging).toMatchObject({ status: 'READY', data: { outcome: 'STOPS_PLANNED' } });
  });

  it('keeps the real viewpoint in rain and never invents an indoor alternative venue', async () => {
    const viewpoint = HIGHWAY_PLACES_SEED.find((p) => p.category === 'VIEWPOINT');
    expect(viewpoint).toBeDefined();
    vi.mocked(placesService.findCorridorPlaces).mockReturnValue(viewpoint ? [toCorridorPlace(viewpoint)] : []);
    vi.mocked(weatherService.getCorridorWeather).mockResolvedValue({
      status: 'AVAILABLE',
      checkpoints: [],
      unavailableCheckpointCount: 0,
      overallCondition: 'Scattered Highway Rain',
      avgTempC: 24,
      maxRainProbabilityPercent: 80,
      hasRainWarning: true,
    });

    const plan = await aiPlanningService.planItinerary({ ...evRequest, durationDays: 1 });
    const items = plan.days.flatMap((d) => d.items);

    expect(items.some((i) => i.type === 'WEATHER_SWAP' || i.isSwapped)).toBe(false);
    const attraction = items.find((i) => i.type === 'ATTRACTION');
    expect(attraction?.locationName).toBe(viewpoint?.name);
    expect(attraction?.weather?.isAdverse).toBe(true);
    expect(attraction?.weather?.rainProbabilityPercent).toBe(80);
    expect(plan.days[0].weatherSummary?.rainWarning).toBe(true);
  });

  it('rejects EV planning without battery capacity and starting SOC instead of assuming a vehicle', async () => {
    const withoutVehicle: PlanItineraryInput = { ...evRequest };
    delete withoutVehicle.batteryCapacityKwh;
    delete withoutVehicle.startingSocPercent;

    await expect(aiPlanningService.planItinerary(withoutVehicle)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
    });
    expect(routeSpy).not.toHaveBeenCalled();
  });

  it('rejects physically invalid battery capacity or starting SOC before routing', async () => {
    const invalid: Array<Partial<PlanItineraryInput>> = [
      { batteryCapacityKwh: 0 },
      { batteryCapacityKwh: -40 },
      { startingSocPercent: -1 },
      { startingSocPercent: 101 },
      { startingSocPercent: 500 },
    ];
    for (const extra of invalid) {
      await expect(aiPlanningService.planItinerary({ ...evRequest, ...extra })).rejects.toMatchObject({ name: 'ZodError' });
    }
    expect(routeSpy).not.toHaveBeenCalled();
  });

  it('maps invalid energy inputs from the route to a 400, never a charging decision', async () => {
    routeSpy.mockResolvedValue({
      ...routeFixture,
      steps: [{ ...routeFixture.steps[0], distanceKm: -75 }, routeFixture.steps[1]],
    });
    const stops = vi.spyOn(CorridorFinder, 'findChargingStops');

    await expect(aiPlanningService.planItinerary(evRequest)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
      details: { issues: [{ field: 'steps.0.distanceKm', message: 'must not be negative' }] },
    });
    expect(stops).not.toHaveBeenCalled();
  });

  it('queries stations under unknown compatibility and lists candidates only, with no charging item', async () => {
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const plan = await aiPlanningService.planItinerary(evRequest);

    // No connector facts in the request: nothing is assumed (DEC-049). The station query runs (DEC-051)
    // and its result is candidates, never stops, so no charging item is shown.
    expect(planner).toHaveBeenCalledWith(
      expect.objectContaining({ vehicleCompatibility: { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' } }),
    );
    expect(plan.charging).toMatchObject({
      status: 'READY',
      data: { outcome: 'COMPATIBILITY_UNKNOWN', candidates: [], rejected: NO_REJECTIONS },
    });
    expect(plan.days.flatMap((d) => d.items).some((i) => i.type === 'CHARGING_STOP')).toBe(false);
    // The charging need is still reported.
    expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
  });

  it('passes connectors the caller states as KNOWN, USER_ENTERED compatibility', async () => {
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const plan = await aiPlanningService.planItinerary({ ...evRequest, supportedConnectors: ['TYPE2'] });

    const known = { status: 'KNOWN', supportedConnectors: ['TYPE2'], source: 'USER_ENTERED' };
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ vehicleCompatibility: known }));
    expect(plan.charging).toMatchObject({ status: 'READY', data: { vehicleCompatibility: known } });
    expect(plan.days.flatMap((d) => d.items).some((i) => i.type === 'CHARGING_STOP')).toBe(false);
  });

  it('resolves the itinerary policy from the configured defaults and uses it for energy and charging', async () => {
    const simulate = vi.spyOn(RangePredictor, 'simulateRoute');
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const plan = await aiPlanningService.planItinerary(evRequest);

    expect(plan.planningPolicy).toEqual({
      minimumArrivalSocPercent: { value: 15, source: 'SYSTEM_DEFAULT' },
      targetArrivalSocPercent: { value: 20, source: 'SYSTEM_DEFAULT' },
      chargingTargetSocPercent: { value: 70, source: 'SYSTEM_DEFAULT' },
      // HVAC is not a user choice on this endpoint: no policy value is recorded for it.
      targetCabinTempC: null,
      hvacActive: null,
    });
    expect(simulate).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 15 }));
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 15, chargingTargetSocPercent: 70 }));
  });

  it('takes the reserve and charging target from injected policy defaults', async () => {
    const simulate = vi.spyOn(RangePredictor, 'simulateRoute');
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');
    const service = new AiPlanningService({ minimumArrivalSocPercent: 18, targetArrivalSocPercent: 25, chargingTargetSocPercent: 60 });

    const plan = await service.planItinerary(evRequest);

    expect(plan.planningPolicy?.minimumArrivalSocPercent).toEqual({ value: 18, source: 'SYSTEM_DEFAULT' });
    expect(simulate).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 18 }));
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 18, chargingTargetSocPercent: 60 }));
  });

  it('keeps an UNKNOWN energy assessment when terrain is not modelled', async () => {
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');
    routeSpy.mockResolvedValue({
      ...routeFixture,
      steps: routeFixture.steps.map((st) => ({ ...st, startElevationMeters: null, endElevationMeters: null })),
      elevationAvailable: false,
    });

    const plan = await aiPlanningService.planItinerary(evRequest);

    expect(plan.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(plan.charging).toEqual({
      status: 'UNAVAILABLE',
      reason: { code: 'DEPENDENCY_UNAVAILABLE', message: expect.any(String), dependsOn: 'ENERGY' },
    });
    expect(planner).not.toHaveBeenCalled();
  });

  it('keeps the itinerary when the station query fails, reporting charging as FAILED (not as no stations)', async () => {
    vi.mocked(stationRepository.findIdsAlongCorridor).mockRejectedValue(new Error('db down'));

    const plan = await aiPlanningService.planItinerary(evRequest);

    expect(plan.charging).toEqual({
      status: 'FAILED',
      error: { code: 'CHARGER_DATA_UNAVAILABLE', message: expect.any(String), retryable: true },
    });
    expect(plan.days.flatMap((d) => d.items).some((i) => i.type === 'CHARGING_STOP')).toBe(false);
    expect(plan.totalDistanceKm).toBe(150);
    expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
  });

  it('does not turn an unrelated energy-model failure into a 400', async () => {
    const failure = new Error('model bug');
    vi.spyOn(RangePredictor, 'simulateRoute').mockImplementation(() => {
      throw failure;
    });

    await expect(aiPlanningService.planItinerary(evRequest)).rejects.toBe(failure);
  });

  it('does not attach SOC values to PETROL itineraries', async () => {
    const plan = await aiPlanningService.planItinerary({
      ...evRequest,
      mode: 'PETROL',
      batteryCapacityKwh: undefined,
      startingSocPercent: undefined,
    });

    for (const item of plan.days.flatMap((d) => d.items)) {
      expect(item.socExpectedPercent).toBeUndefined();
    }
  });

  it('propagates the canonical route error instead of planning on a synthetic route', async () => {
    routeSpy.mockRejectedValue(new AppError('NO_ROUTE_FOUND', 422, 'no route'));

    await expect(aiPlanningService.planItinerary(evRequest)).rejects.toMatchObject({ code: 'NO_ROUTE_FOUND', statusCode: 422 });
  });

  it('builds Live HUD maneuvers only from provider steps: null text stays null, unmappable is UNKNOWN', async () => {
    const plan = (await aiPlanningService.planItinerary(evRequest)) as unknown as { turnByTurnManeuvers: unknown[] };
    expect(plan.turnByTurnManeuvers).toEqual([
      { instruction: 'Head east', maneuverType: 'UNKNOWN', distanceMeters: 75_000, roadName: 'Test Expressway' },
      { instruction: null, maneuverType: 'TURN_RIGHT', distanceMeters: 75_000, roadName: null },
      { instruction: 'Keep left', maneuverType: 'UNKNOWN', distanceMeters: 0, roadName: null },
    ]);
    expect(JSON.stringify(plan.turnByTurnManeuvers)).not.toMatch(/Continue on highway|Highway Segment/);
  });

  it('returns no maneuvers, rather than placeholders, when the provider gave no steps', async () => {
    routeSpy.mockResolvedValue({
      ...routeFixture,
      route: { ...providerRoute, legs: [{ distanceMeters: 150_000, durationSeconds: 9_000, steps: [] }] },
    });
    const plan = (await aiPlanningService.planItinerary(evRequest)) as unknown as { turnByTurnManeuvers: unknown[] };
    expect(plan.turnByTurnManeuvers).toEqual([]);
  });

  it('reports a decided charging requirement only when terrain is modelled', async () => {
    const plan = await aiPlanningService.planItinerary(evRequest);
    expect(plan.energyAssessment?.terrain).toBe('MODELLED');
    expect(['REQUIRED', 'NOT_REQUIRED']).toContain(plan.energyAssessment?.chargingRequirement);
    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
  });

  it('marks the itinerary energy estimate NOT_MODELLED / UNKNOWN when elevation is unavailable', async () => {
    routeSpy.mockResolvedValue({
      ...routeFixture,
      elevationAvailable: false,
      steps: routeFixture.steps.map((s) => ({ ...s, startElevationMeters: null, endElevationMeters: null })),
    });
    const plan = await aiPlanningService.planItinerary(evRequest);
    expect(plan.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
    // The DTO rejects a decided requirement without terrain.
    expect(
      TripItineraryResponseSchema.safeParse({ ...plan, energyAssessment: { terrain: 'NOT_MODELLED', chargingRequirement: 'NOT_REQUIRED' } }).success,
    ).toBe(false);
  });

  it('has no energy assessment for a PETROL trip', async () => {
    const plan = await aiPlanningService.planItinerary({ ...evRequest, mode: 'PETROL', batteryCapacityKwh: undefined, startingSocPercent: undefined });
    expect(plan.energyAssessment).toBeNull();
    expect(plan.charging).toEqual({ status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } });
    expect(plan.planningPolicy).toBeNull();
    expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
  });

  it('never lets the AI itinerary override provider geometry, totals or maneuvers', async () => {
    const deterministic = await aiPlanningService.planItinerary(evRequest);
    const aiOutput = {
      ...deterministic,
      title: 'AI-generated title',
      totalDistanceKm: 999,
      totalDurationMinutes: 1,
      routeGeometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
      turnByTurnManeuvers: [{ instruction: 'Invented', maneuverType: 'STRAIGHT', distanceMeters: 1, roadName: 'Invented Rd' }],
      // The AI claims the opposite charging decision.
      energyAssessment: {
        terrain: 'MODELLED',
        chargingRequirement: deterministic.energyAssessment?.chargingRequirement === 'REQUIRED' ? 'NOT_REQUIRED' : 'REQUIRED',
      },
    };
    config.GEMINI_API_KEY = 'test-key-not-real';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiOutput) }] } }] }), { status: 200 }),
    );

    const plan = (await aiPlanningService.planItinerary(evRequest)) as unknown as Record<string, unknown>;
    // The AI itinerary was used (its own narrative survives) ...
    expect(plan.title).toBe('AI-generated title');
    // ... but route facts are the provider's.
    expect(plan.totalDistanceKm).toBe(150);
    expect(plan.totalDurationMinutes).toBe(150);
    expect(plan.routeGeometry).toEqual({ type: 'LineString', coordinates: routeFixture.coordinates });
    expect(JSON.stringify(plan.turnByTurnManeuvers)).not.toContain('Invented');
    expect(plan.energyAssessment).toEqual(deterministic.energyAssessment);
  });

  describe('AI charging stops are controlled by the deterministic planner', () => {
    /** Serves `output` as the Gemini response and returns the fetch spy (to inspect the prompt). */
    function mockGemini(output: unknown) {
      config.GEMINI_API_KEY = 'test-key-not-real';
      return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] }), {
          status: 200,
        })
      );
    }
    const promptOf = (fetchSpy: ReturnType<typeof mockGemini>) =>
      JSON.parse(String((fetchSpy.mock.calls[0][1] as RequestInit).body)).contents[0].parts[0].text as string;

    /** A plausible AI itinerary built on the deterministic one, with an AI title to tell them apart. */
    async function aiItinerary(edit: (days: TripItineraryResponse['days']) => void = () => {}) {
      const base = await aiPlanningService.planItinerary(evRequest);
      const days = structuredClone(base.days);
      edit(days);
      return { ...base, title: 'AI-generated title', days };
    }
    const inventedStop = {
      id: 'ai-charge',
      timeSlot: '10:00 AM - 10:30 AM',
      type: 'CHARGING_STOP' as const,
      title: 'Ultra-fast charge at Invented Power Hub',
      description: '350 kW, always available, 20 minutes to 80%.',
      locationName: 'Invented Power Hub',
      coordinates: { latitude: 18.9, longitude: 73.1 },
      durationMinutes: 20,
      estimatedCost: 150,
      chargingPowerKw: 350,
      socExpectedPercent: 80,
    };
    const withDeterministicStop = (stop: StopSpec) => withPlannedStops([stop]);
    const fixtureStop: StopSpec = {
      stationId: '00000000-0000-4000-8000-0000000000aa',
      stationName: 'Fixture Station',
      latitude: 18.8,
      longitude: 73.3,
      arrivalSocPercent: 22,
      chargeMinutes: 40,
      cost: 412,
      routeKm: 80,
    };
    const chargingItems = (plan: TripItineraryResponse) =>
      plan.days.flatMap((d) => d.items).filter((i) => i.type === 'CHARGING_STOP');

    it('REQUIRED with no verified stops: passes the authoritative assessment to the model and keeps it', async () => {
      const output = await aiItinerary();
      const fetchSpy = mockGemini(output);

      const plan = await aiPlanningService.planItinerary(evRequest);

      const prompt = promptOf(fetchSpy);
      expect(prompt).toContain('"energyAssessment":{"terrain":"MODELLED","chargingRequirement":"REQUIRED"}');
      expect(prompt).toContain('"chargingStops":[]');
      expect(prompt).toContain('energyAssessment is the authoritative result');
      // An honest AI itinerary is used, with no charging stop and the deterministic requirement.
      expect(plan.title).toBe('AI-generated title');
      expect(chargingItems(plan)).toEqual([]);
      expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    });

    it('REQUIRED: rejects an AI itinerary that claims no charging is needed', async () => {
      const output = await aiItinerary((days) => {
        days[0].summary = 'An easy run: no charging needed, the battery has sufficient range.';
      });
      mockGemini(output);

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).not.toBe('AI-generated title');
      expect(JSON.stringify(plan)).not.toMatch(/no charging needed|sufficient range/i);
      expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    });

    it('UNKNOWN with no stops: keeps UNKNOWN and rejects a "single charge" claim', async () => {
      routeSpy.mockResolvedValue({
        ...routeFixture,
        steps: routeFixture.steps.map((st) => ({ ...st, startElevationMeters: null, endElevationMeters: null })),
        elevationAvailable: false,
      });
      const honest = await aiItinerary();
      const fetchSpy = mockGemini(honest);

      const accepted = await aiPlanningService.planItinerary(evRequest);
      expect(promptOf(fetchSpy)).toContain('"energyAssessment":{"terrain":"NOT_MODELLED","chargingRequirement":"UNKNOWN"}');
      expect(accepted.title).toBe('AI-generated title');
      expect(chargingItems(accepted)).toEqual([]);
      expect(accepted.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });

      vi.mocked(globalThis.fetch).mockRestore();
      mockGemini({ ...honest, weatherOverview: 'Easily done on a single charge.' });
      const rejected = await aiPlanningService.planItinerary(evRequest);
      expect(rejected.title).not.toBe('AI-generated title');
      expect(rejected.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    });

    it('rejects a model-invented CHARGING_STOP and never shows the invented station', async () => {
      const output = await aiItinerary((days) => {
        days[0].items.splice(1, 0, inventedStop);
      });
      mockGemini(output);

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).not.toBe('AI-generated title');
      expect(chargingItems(plan)).toEqual([]);
      expect(JSON.stringify(plan)).not.toContain('Invented Power Hub');
    });

    it('rewrites a matched AI charging stop from the deterministic record', async () => {
      withDeterministicStop(fixtureStop);
      const output = await aiItinerary((days) => {
        for (const d of days) d.items = d.items.filter((i) => i.type !== 'CHARGING_STOP');
        days[0].items.splice(1, 0, {
          ...inventedStop,
          locationName: 'Fixture Station',
          coordinates: { latitude: 18.8005, longitude: 73.3005 },
        });
      });
      mockGemini(output);

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).toBe('AI-generated title');
      const [charge] = chargingItems(plan);
      expect(chargingItems(plan)).toHaveLength(1);
      expect(charge).toMatchObject({
        locationName: 'Fixture Station',
        coordinates: { latitude: 18.8, longitude: 73.3 },
        chargingPowerKw: 60,
        estimatedCost: 412,
        socExpectedPercent: 70,
        durationMinutes: 40,
        amenities: ['EV_CHARGING'],
      });
      expect(JSON.stringify(charge)).not.toMatch(/350 kW|always available|Ultra-fast/);
    });

    it('rejects an AI itinerary that renames, duplicates or drops a deterministic stop', async () => {
      withDeterministicStop(fixtureStop);
      const variants = [
        // Renamed (same place, different station name).
        await aiItinerary((days) => {
          for (const d of days) d.items = d.items.filter((i) => i.type !== 'CHARGING_STOP');
          days[0].items.push({ ...inventedStop, coordinates: { latitude: 18.8, longitude: 73.3 } });
        }),
        // Duplicated.
        await aiItinerary((days) => {
          for (const d of days) d.items = d.items.filter((i) => i.type !== 'CHARGING_STOP');
          const copy = { ...inventedStop, locationName: 'Fixture Station', coordinates: { latitude: 18.8, longitude: 73.3 } };
          days[0].items.push(copy, { ...copy, id: 'ai-charge-2' });
        }),
        // Dropped.
        await aiItinerary((days) => {
          for (const d of days) d.items = d.items.filter((i) => i.type !== 'CHARGING_STOP');
        }),
      ];

      for (const output of variants) {
        vi.restoreAllMocks();
        routeSpy = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeFixture);
        vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue([]);
        vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([]);
        vi.spyOn(placesService, 'findCorridorPlaces').mockReturnValue([]);
        vi.spyOn(weatherService, 'getCorridorWeather').mockResolvedValue(weatherUnavailable);
        withDeterministicStop(fixtureStop);
        mockGemini(output);

        const plan = await aiPlanningService.planItinerary(evRequest);

        // The deterministic planner is used instead, and it shows the real stop only.
        expect(plan.title).not.toBe('AI-generated title');
        expect(chargingItems(plan).map((i) => i.locationName)).toEqual(['Fixture Station']);
        expect(JSON.stringify(plan)).not.toContain('Invented Power Hub');
      }
    });

    it('drops model-written SOC and charger power outside verified stops and recomputes the total', async () => {
      const output = await aiItinerary((days) => {
        days[0].items = days[0].items.map((i) => ({ ...i, socExpectedPercent: 55, chargingPowerKw: 150 }));
      });
      mockGemini({ ...output, totalEstimatedCost: 99_999 });

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).toBe('AI-generated title');
      for (const item of plan.days.flatMap((d) => d.items)) {
        expect(item.socExpectedPercent).toBeUndefined();
        expect(item.chargingPowerKw).toBeUndefined();
      }
      const itemSum = plan.days.flatMap((d) => d.items).reduce((sum, i) => sum + (i.estimatedCost ?? 0), 0);
      expect(plan.totalEstimatedCost).toBe(itemSum);
    });

    it('keeps a model-omitted item cost unknown (null) and leaves it out of the total, never as 0', async () => {
      const output = await aiItinerary((days) => {
        const drive = days[0].items.find((i) => i.id === 'item-d1-drive-1') as Record<string, unknown> | undefined;
        expect(drive?.estimatedCost).toBe(200);
        if (drive) delete drive.estimatedCost;
      });
      mockGemini(output);

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).toBe('AI-generated title');
      const drive = plan.days[0].items.find((i) => i.id === 'item-d1-drive-1');
      expect(drive?.estimatedCost).toBeNull();
      // Known costs only: day 2's 200 toll; the unknown day-1 toll is left out (not restored as 200).
      expect(plan.totalEstimatedCost).toBe(200);
    });

    it('never passes charging candidates to the AI prompt or into charging items', async () => {
      vi.mocked(stationRepository.findIdsAlongCorridor).mockResolvedValue([{ id: CANDIDATE_ID }]);
      vi.mocked(stationRepository.findManyByIds).mockResolvedValue([candidateRow()]);
      const fetchSpy = mockGemini(await aiItinerary());

      const plan = await aiPlanningService.planItinerary(evRequest);

      // The candidate is in the deterministic charging section, unconfirmed ...
      expect(plan.charging).toMatchObject({
        status: 'READY',
        data: { outcome: 'COMPATIBILITY_UNKNOWN', candidates: [{ stationId: CANDIDATE_ID, stopEligibility: { confirmed: false } }] },
      });
      // ... but never offered to the model, nor shown as a charging item.
      const prompt = promptOf(fetchSpy);
      expect(prompt).toContain('"chargingStops":[]');
      expect(prompt).not.toContain(CANDIDATE_ID);
      expect(prompt).not.toContain('Candidate Fixture Station');
      expect(chargingItems(plan)).toEqual([]);
    });

    it('overwrites a model-written charging section and planning policy with the deterministic ones', async () => {
      const deterministic = await aiPlanningService.planItinerary(evRequest);
      const output = await aiItinerary();
      mockGemini({
        ...output,
        charging: { status: 'READY', completedAt: '2026-10-13T10:00:00.000Z', data: { outcome: 'NOT_REQUIRED', vehicleCompatibility: { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' } } },
        planningPolicy: { ...deterministic.planningPolicy, minimumArrivalSocPercent: { value: 5, source: 'USER_SELECTED' } },
      });

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).toBe('AI-generated title');
      expect(plan.charging).toMatchObject({ status: 'READY', data: { outcome: 'COMPATIBILITY_UNKNOWN' } });
      expect(plan.planningPolicy).toEqual(deterministic.planningPolicy);
    });

    it('applies the no-charging-claim check even when the model reports a non-EV mode', async () => {
      const output = await aiItinerary((days) => {
        days[0].summary = 'No charging needed today.';
      });
      mockGemini({ ...output, mode: 'PETROL' });

      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.title).not.toBe('AI-generated title');
      expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    });

    describe('seeded place charger claims never reach the itinerary or the prompt (DEC-053)', () => {
      const claimsCharger = (p: (typeof HIGHWAY_PLACES_SEED)[number]) =>
        p.hasEvCharger === true || p.amenities.includes('EV_CHARGING');
      const seedByName = new Map(HIGHWAY_PLACES_SEED.map((p) => [p.name, p]));
      /** No dietary filter, so the corridor yields dhabas, the viewpoint and the stay. */
      const allPlacesRequest: PlanItineraryInput = { ...evRequest, dietaryPreferences: [] };
      /** The real places service over the real (unchanged) seed. */
      const useRealSeedPlaces = () =>
        vi
          .mocked(placesService.findCorridorPlaces)
          .mockImplementation((query) => new PlacesService(HIGHWAY_PLACES_SEED).findCorridorPlaces(query));
      const nonChargingItems = (plan: TripItineraryResponse) =>
        plan.days.flatMap((d) => d.items).filter((i) => i.type !== 'CHARGING_STOP');

      it('real seed places: no charger amenity, power or seed charger text on any itinerary item', async () => {
        useRealSeedPlaces();

        const plan = await aiPlanningService.planItinerary(allPlacesRequest);

        expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
        const items = nonChargingItems(plan);
        // The items built from a place record are present, from charger-flagged records and from one without
        // a claim. (A later day's DEPARTURE only reuses the stay's name and coordinates.)
        const PLACE_ITEM_TYPES = ['FOOD_STOP', 'ATTRACTION', 'HOTEL_CHECKIN'];
        const fromPlaces = items.filter((i) => PLACE_ITEM_TYPES.includes(i.type));
        for (const item of fromPlaces) expect(seedByName.has(item.locationName)).toBe(true);
        expect(new Set(fromPlaces.map((i) => i.type))).toEqual(new Set(PLACE_ITEM_TYPES));
        expect(fromPlaces.some((i) => claimsCharger(seedByName.get(i.locationName)!))).toBe(true);
        expect(fromPlaces.some((i) => !claimsCharger(seedByName.get(i.locationName)!))).toBe(true);

        for (const item of items) {
          // Structural: charging facts exist only on CHARGING_STOP items.
          expect(item.amenities ?? []).not.toContain('EV_CHARGING');
          expect(item.chargingPowerKw).toBeUndefined();
          // Targeted content: no charger wording in titles or descriptions, no null rendered as text.
          expect(`${item.title} ${item.description}`).not.toMatch(/charg/i);
          expect(item.description).not.toMatch(/\bnull\b|\bundefined\b/);
        }
        for (const item of fromPlaces) {
          const source = seedByName.get(item.locationName)!;
          if (source.evChargerDetails) expect(JSON.stringify(item)).not.toContain(source.evChargerDetails);
          if (claimsCharger(source)) {
            expect(item.description).not.toContain(source.description);
          } else {
            expect(item.description).toContain(source.description);
          }
          expect(item.amenities).toEqual(source.amenities.filter((a) => a !== 'EV_CHARGING'));
        }
        // Targeted: the Kinara and Fariyas seed phrases are not carried over.
        const serialized = JSON.stringify(plan);
        expect(serialized).not.toContain('high-speed EV charging on-site');
        expect(serialized).not.toContain('zero-anxiety overnight EV charging');
      });

      it('real seed places: the AI prompt carries no charger field, amenity, detail or charger description', async () => {
        useRealSeedPlaces();
        const fetchSpy = mockGemini({}); // Invalid output: the deterministic planner is used; only the prompt matters.

        await aiPlanningService.planItinerary(allPlacesRequest);

        const prompt = promptOf(fetchSpy);
        const context = JSON.parse(prompt.slice(prompt.indexOf('Context Data:\n') + 'Context Data:\n'.length)) as {
          curatedPlaces: {
            dhabas: Record<string, unknown>[];
            viewpoints: { name: string; desc: string | null }[];
            stays: { name: string; amenities: string[] }[];
          };
        };
        const { dhabas, viewpoints, stays } = context.curatedPlaces;
        expect(dhabas.length).toBeGreaterThan(0);
        expect(viewpoints.length).toBeGreaterThan(0);
        expect(stays.length).toBeGreaterThan(0);
        // Structural: only the listed fields, no charger key, no EV_CHARGING amenity.
        for (const d of dhabas) expect(Object.keys(d).sort()).toEqual(['name', 'rating', 'specialties']);
        for (const s of stays) expect(s.amenities).not.toContain('EV_CHARGING');
        for (const v of viewpoints) {
          const source = seedByName.get(v.name)!;
          expect(v.desc).toBe(claimsCharger(source) ? null : source.description);
        }
        // Targeted content over the place context sent to the model.
        const places = JSON.stringify(context.curatedPlaces);
        expect(places).not.toMatch(/hasEvCharger|evChargerDetails|EV_CHARGING|charg/i);
        for (const source of HIGHWAY_PLACES_SEED) {
          if (source.evChargerDetails) expect(prompt).not.toContain(source.evChargerDetails);
          if (claimsCharger(source)) expect(prompt).not.toContain(source.description);
        }
      });

      it('handles withheld (null) descriptions neutrally, without inventing text', async () => {
        const seed = (category: string) => HIGHWAY_PLACES_SEED.find((p) => p.category === category && claimsCharger(p))!;
        const viewpoint = HIGHWAY_PLACES_SEED.find((p) => p.category === 'VIEWPOINT')!;
        // A viewpoint that claims a charger (mutated test record) has its description withheld too.
        const places = [seed('DHABA'), seed('STAY'), { ...viewpoint, hasEvCharger: true }].map(toCorridorPlace);
        for (const place of places) expect(place.description).toBeNull();
        vi.mocked(placesService.findCorridorPlaces).mockReturnValue(places);
        vi.mocked(weatherService.getCorridorWeather).mockResolvedValue({
          status: 'AVAILABLE',
          checkpoints: [],
          unavailableCheckpointCount: 0,
          overallCondition: 'Scattered Highway Rain',
          avgTempC: 24,
          maxRainProbabilityPercent: 80,
          hasRainWarning: true,
        });

        const plan = await aiPlanningService.planItinerary(allPlacesRequest);

        expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
        const item = (type: string) => plan.days.flatMap((d) => d.items).find((i) => i.type === type);
        // Only facts from structured fields remain; nothing stands in for the withheld text.
        expect(item('FOOD_STOP')?.description).toMatch(/^Specializing in /);
        expect(item('ATTRACTION')?.description).toBe(
          'Rain is likely (80% chance) along the corridor; check conditions before visiting this outdoor stop.'
        );
        expect(item('HOTEL_CHECKIN')?.description).toBe('');
        expect(JSON.stringify(plan)).not.toMatch(/\bnull Specializing|undefined/);
      });

      it('drops a model-written EV_CHARGING amenity from non-charging items; the deterministic stop keeps it', async () => {
        withDeterministicStop(fixtureStop);
        const output = await aiItinerary((days) => {
          for (const d of days) {
            d.items = d.items.map((i) => (i.type === 'CHARGING_STOP' ? i : { ...i, amenities: ['EV_CHARGING', 'PARKING'] }));
          }
        });
        expect(chargingItems(output as TripItineraryResponse)).toHaveLength(1);
        mockGemini(output);

        const plan = await aiPlanningService.planItinerary(evRequest);

        // The AI itinerary is used (sanitized, not rejected) ...
        expect(plan.title).toBe('AI-generated title');
        const others = nonChargingItems(plan);
        expect(others.length).toBeGreaterThan(0);
        for (const item of others) expect(item.amenities).toEqual(['PARKING']);
        // ... and the deterministic CHARGING_STOP is the only item carrying EV_CHARGING.
        const [charge] = chargingItems(plan);
        expect(chargingItems(plan)).toHaveLength(1);
        expect(charge).toMatchObject({ locationName: 'Fixture Station', amenities: ['EV_CHARGING'] });
      });

      it('deterministic path: a planned CHARGING_STOP keeps EV_CHARGING alongside real seed places', async () => {
        useRealSeedPlaces();
        withDeterministicStop(fixtureStop);

        const plan = await aiPlanningService.planItinerary(allPlacesRequest);

        expect(chargingItems(plan).map((i) => i.amenities)).toEqual([['EV_CHARGING']]);
        for (const item of nonChargingItems(plan)) expect(item.amenities ?? []).not.toContain('EV_CHARGING');
      });
    });
  });

  describe('deterministic (heuristic) itinerary charging facts', () => {
    const stop = (n: number, cost: number | null): StopSpec => ({
      stationId: `00000000-0000-4000-8000-00000000000${n}`,
      stationName: `Fixture Station ${n}`,
      latitude: 18.8,
      longitude: 73.3,
      arrivalSocPercent: 20,
      chargeMinutes: 30 + n,
      cost,
      routeKm: 40 * n,
    });
    const planWithStops = (stops: StopSpec[]) => {
      withPlannedStops(stops);
      return aiPlanningService.planItinerary(evRequest);
    };
    const charges = (plan: TripItineraryResponse) =>
      plan.days.flatMap((d) => d.items).filter((i) => i.type === 'CHARGING_STOP');

    it('shows a single planned stop once on a 2-day trip and counts its cost once', async () => {
      const plan = await planWithStops([stop(1, 412)]);

      // Previously the stop was assigned by day index modulo the stop count: shown on both days, cost x2.
      expect(charges(plan)).toHaveLength(1);
      expect(charges(plan)[0]).toMatchObject({ locationName: 'Fixture Station 1', estimatedCost: 412, durationMinutes: 31 });
      // No places are known: 2 days of tolls (200) plus the one charge.
      expect(plan.totalEstimatedCost).toBe(2 * 200 + 412);
    });

    it('shows every planned stop exactly once, in route order, when there are more stops than days', async () => {
      const plan = await planWithStops([stop(1, 100), stop(2, 200), stop(3, 300)]);

      // Previously stop 3 was dropped (day index modulo stop count).
      expect(plan.days.map((d) => d.items.filter((i) => i.type === 'CHARGING_STOP').map((i) => i.locationName))).toEqual([
        ['Fixture Station 1'],
        ['Fixture Station 2', 'Fixture Station 3'],
      ]);
      expect(new Set(plan.days.flatMap((d) => d.items).map((i) => i.id)).size).toBe(plan.days.flatMap((d) => d.items).length);
      expect(plan.totalEstimatedCost).toBe(2 * 200 + 100 + 200 + 300);
    });

    it('keeps an unknown charging cost unknown and leaves it out of the total, never as 0', async () => {
      const plan = await planWithStops([stop(1, null)]);

      expect(charges(plan)).toHaveLength(1);
      expect(charges(plan)[0].estimatedCost).toBeNull();
      // Known costs only: 2 days of tolls; the unknown charging cost is not counted.
      expect(plan.totalEstimatedCost).toBe(2 * 200);
      expect(TripItineraryResponseSchema.safeParse(plan).success).toBe(true);
    });

    it('REQUIRED with no stops: shows SOC only where known and makes no range claim', async () => {
      const plan = await aiPlanningService.planItinerary(evRequest);

      expect(plan.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
      expect(charges(plan)).toEqual([]);
      // Only the requested starting SOC is known; no heuristic drain, 15%/20% floor or overnight recharge.
      const withSoc = plan.days.flatMap((d) => d.items).filter((i) => i.socExpectedPercent !== undefined);
      expect(withSoc.map((i) => [i.id, i.socExpectedPercent])).toEqual([['item-d1-dep', 85]]);
      expect(JSON.stringify(plan)).not.toMatch(/range anxiety/i);
    });
  });

  it('generates a 1-day PETROL trip ending with the arrival item', async () => {
    const plan = await aiPlanningService.planItinerary({
      origin: { name: 'Delhi Connaught Place', latitude: 28.6304, longitude: 77.2177 },
      destination: { name: 'Agra Taj Mahal', latitude: 27.1751, longitude: 78.0421 },
      mode: 'PETROL',
      durationDays: 1,
      travelerCount: 4,
      budgetTier: 'LUXURY',
      dietaryPreferences: ['ALL'],
      interests: ['HERITAGE', 'FOOD'],
    });

    expect(plan.totalDays).toBe(1);
    expect(plan.mode).toBe('PETROL');
    const lastItem = plan.days[0].items[plan.days[0].items.length - 1];
    expect(lastItem.type).toBe('REST_STOP');
    expect(lastItem.title).toContain('Arrival');
  });

  it('embeds corridor scam advisories into itinerary items', async () => {
    const plan = await aiPlanningService.planItinerary(evRequest);

    const itemsWithAdvisory = plan.days.flatMap((d) => d.items).filter((i) => Boolean(i.scamAdvisory));
    expect(itemsWithAdvisory.length).toBeGreaterThan(0);
    expect(itemsWithAdvisory[0].scamAdvisory).toContain('Tourist Advisory');
  });
});
