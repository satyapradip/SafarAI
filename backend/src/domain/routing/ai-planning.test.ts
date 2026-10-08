import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TripItineraryResponseSchema, ChargingStopRecommendation, PlanItineraryInput } from '@safarai/types';
import { aiPlanningService } from '../../services/ai-planning.service.js';
import { placesService } from '../../services/places.service.js';
import { weatherService, CorridorWeatherReport } from '../../services/weather.service.js';
import { ResilientRoutingProvider, ResilientRouteOutput } from './resilient-routing-provider.js';
import { CorridorFinder } from './corridor-finder.js';
import { ServiceUnavailableError } from '../../middleware/error.middleware.js';
import { HIGHWAY_PLACES_SEED } from '../../db/seed-places.js';

/** Provider-shaped route fixture (test data). */
const routeFixture: ResilientRouteOutput = {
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

beforeEach(() => {
  routeSpy = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeFixture);
  vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue([]);
  vi.spyOn(placesService, 'findCorridorPlaces').mockReturnValue([]);
  vi.spyOn(weatherService, 'getCorridorWeather').mockResolvedValue(weatherUnavailable);
});

afterEach(() => {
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

  it('uses real charging-stop recommendations unchanged, without invented amenities', async () => {
    const station: ChargingStopRecommendation = {
      stationId: '00000000-0000-4000-8000-0000000000aa',
      stationName: 'Fixture Station',
      networkName: 'Fixture Network',
      latitude: 18.8,
      longitude: 73.3,
      detourDistanceKm: 1.2,
      arrivalSocPercent: 22,
      targetSocPercent: 80,
      estimatedChargeMinutes: 40,
      chargerPowerKw: 60,
      connectorType: 'CCS2',
      tariffPerKwh: 18,
      estimatedCost: 412,
    };
    vi.mocked(CorridorFinder.findChargingStops).mockResolvedValue([station]);

    const plan = await aiPlanningService.planItinerary(evRequest);
    const charge = plan.days.flatMap((d) => d.items).find((i) => i.type === 'CHARGING_STOP');

    expect(charge).toBeDefined();
    expect(charge?.locationName).toBe('Fixture Station');
    expect(charge?.estimatedCost).toBe(412);
    expect(charge?.amenities).toEqual(['EV_CHARGING']);
    expect(charge?.description).not.toMatch(/verified|restroom/i);
  });

  it('keeps the real viewpoint in rain and never invents an indoor alternative venue', async () => {
    const viewpoint = HIGHWAY_PLACES_SEED.find((p) => p.category === 'VIEWPOINT');
    expect(viewpoint).toBeDefined();
    vi.mocked(placesService.findCorridorPlaces).mockReturnValue(viewpoint ? [viewpoint] : []);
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

  it('propagates ROUTE_UNAVAILABLE instead of planning on a synthetic route', async () => {
    routeSpy.mockRejectedValue(new ServiceUnavailableError('ROUTE_UNAVAILABLE', 'no route'));

    await expect(aiPlanningService.planItinerary(evRequest)).rejects.toMatchObject({ code: 'ROUTE_UNAVAILABLE' });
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
