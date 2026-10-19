import {
  PlanItineraryInput,
  PlanItineraryRequest,
  PlanItineraryRequestSchema,
  TripItineraryResponse,
  TripItineraryResponseSchema,
  DayPlanDto,
  ItineraryItemDto,
  CorridorPlaceDto,
  ChargingStopRecommendation,
  CorridorSafetyReportDto,
  VehicleConnectorCompatibility,
  TurnByTurnManeuverDto,
  ManeuverTypeEnum,
  RouteResult,
  RouteStep,
  EnergyAssessment,
  ARCHITECTURE_POLICY_DEFAULTS,
  chargingConsistencyIssues,
  legacyChargingStopsFromSection,
  resolvePlanningPolicy,
  type ChargingSection,
  type PlanningPolicy,
  type PlanningPolicyDefaults,
} from '@safarai/types';
import { config } from '../config/index.js';
import { logger, BadRequestError } from '../middleware/error.middleware.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import {
  InvalidEnergyInputError,
  RangePredictor,
  type RangePredictorParams,
} from '../domain/prediction/range-predictor.js';
import { chargingSectionNotApplicable, planChargingSection } from '../domain/routing/charging-section.js';
import { requestedVehicleCompatibility } from '../domain/routing/connector-compatibility.js';
import { TopographicSynthesizer } from '../domain/routing/topographic-synthesizer.js';
import { placesService } from './places.service.js';
import { safetyService } from './safety.service.js';
import { weatherService, CorridorWeatherReport } from './weather.service.js';

export class AiPlanningService {
  /** @param policyDefaults The configured planning policy defaults (ARCHITECTURE §8 baseline). */
  constructor(private readonly policyDefaults: PlanningPolicyDefaults = ARCHITECTURE_POLICY_DEFAULTS) {}

  /**
   * Generates a personalized, weather-aware multi-day itinerary synthesizing
   * route geometry, EV charging / petrol stops, curated highway dhabas,
   * safety & scam warnings, and rain flags on outdoor stops when weather is known.
   *
   * Accepts the Zod input type (with optional defaulted fields) and
   * parses internally so callers don't need to provide every defaulted field.
   */
  public async planItinerary(rawRequest: PlanItineraryInput): Promise<TripItineraryResponse> {
    const request = PlanItineraryRequestSchema.parse(rawRequest);
    const startTime = Date.now();
    const {
      origin,
      destination,
      mode,
      startDate,
      travelerCount,
      dietaryPreferences,
      batteryCapacityKwh,
      startingSocPercent,
    } = request;

    // EV planning needs real vehicle facts. Missing values are rejected, never defaulted.
    const evInputs = mode === 'EV' ? this.requireEvInputs(batteryCapacityKwh, startingSocPercent) : null;

    // 1. Canonical provider route (throws the canonical route error codes; never synthetic)
    const routeOutput = await ResilientRoutingProvider.getRouteWithElevations(
      { latitude: origin.latitude, longitude: origin.longitude },
      { latitude: destination.latitude, longitude: destination.longitude }
    );

    // 1b. Live HUD maneuvers: only the provider's own steps (possibly none)
    const turnByTurnManeuvers = this.convertStepsToManeuvers(routeOutput.route);

    // 2. Compute EV Physics or Petrol Baseline
    let chargingStops: ChargingStopRecommendation[] = [];
    let netEnergyKwh = 0;
    let co2SavedKg = 0;
    // Confidence of the EV energy estimate; null for non-EV trips.
    let energyAssessment: EnergyAssessment | null = null;
    // Canonical charging result and the policy behind it (DEC-051); NOT_APPLICABLE / null for non-EV trips.
    let charging: ChargingSection = chargingSectionNotApplicable();
    let planningPolicy: PlanningPolicy | null = null;

    if (evInputs) {
      // The itinerary request carries no policy fields: every threshold is the configured system
      // default. HVAC is not a user choice here, so the policy records none (DEC-051).
      const policy = this.resolveDefaultPolicy();
      const simulation = this.simulateOrReject({
        usableBatteryCapacityKwh: evInputs.batteryCapacityKwh * 0.92,
        currentSocPercent: evInputs.startingSocPercent,
        baseConsumptionKwhKm: 0.145,
        ambientTemperatureC: 28,
        hvacActive: true,
        targetCabinTempC: 22,
        payloadKg: travelerCount * 75,
        steps: routeOutput.steps,
        safetyMarginPercent: policy.minimumArrivalSocPercent.value,
      });

      netEnergyKwh = simulation.netEnergyConsumedKwh;
      co2SavedKg = Math.round(simulation.totalDistanceKm * 0.12 * 10) / 10;

      // Only connectors the caller states count (DEC-052); absent = UNKNOWN, never assumed from a
      // vehicle model. A failed station query is FAILED inside the section; the itinerary is still
      // produced (DEC-051).
      const vehicleCompatibility: VehicleConnectorCompatibility = requestedVehicleCompatibility(request.supportedConnectors);
      charging = await planChargingSection({
        energyAssessment: simulation.energyAssessment,
        policy,
        vehicleCompatibility,
        planner: {
          waypoints: simulation.waypoints,
          stepNetEnergyKwh: simulation.stepNetEnergyKwh,
          stepRegenerationKwh: simulation.stepRegenerationKwh,
          departureSocPercent: simulation.departureSocPercent,
          coordinates: routeOutput.coordinates,
          usableBatteryCapacityKwh: evInputs.batteryCapacityKwh * 0.92,
        },
      });
      // Charging items come only from planned stops (STOPS_PLANNED); stations are never synthesized.
      chargingStops = legacyChargingStopsFromSection(charging);
      planningPolicy = policy;
      energyAssessment = simulation.energyAssessment;
    } else {
      co2SavedKg = 0; // Baseline Petrol vehicle
    }

    // 3. Query curated highway places along the corridor
    const primaryDietary = dietaryPreferences.includes('PURE_VEG')
      ? 'PURE_VEG'
      : dietaryPreferences.includes('JAIN')
      ? 'JAIN_FRIENDLY'
      : 'ALL';

    const corridorPlaces = placesService.findCorridorPlaces({
      originLat: origin.latitude,
      originLng: origin.longitude,
      destLat: destination.latitude,
      destLng: destination.longitude,
      dietary: primaryDietary,
      minRating: 3.8,
      maxDetourKm: 20,
    });

    // No known places along the corridor => empty lists. Places are never synthesized.
    const dhabas = corridorPlaces.filter((p) => p.category === 'DHABA' || p.category === 'RESTAURANT');
    const viewpoints = corridorPlaces.filter((p) => p.category === 'VIEWPOINT');
    const stays = corridorPlaces.filter((p) => p.category === 'STAY');

    // 4. Query corridor safety score and scam radar
    const safetyReport = safetyService.getCorridorSafetyReport({
      originLat: origin.latitude,
      originLng: origin.longitude,
      destLat: destination.latitude,
      destLng: destination.longitude,
      maxDetourKm: 20,
    });

    // 5. Query 5-day corridor weather forecast
    const corridorCoords = [
      { latitude: origin.latitude, longitude: origin.longitude, name: origin.name },
      ...routeOutput.coordinates.slice(1, -1).map(([lng, lat]) => ({ latitude: lat, longitude: lng })),
      { latitude: destination.latitude, longitude: destination.longitude, name: destination.name },
    ];
    const weatherReport = await weatherService.getCorridorWeather(corridorCoords, startDate);

    // 6. Synthesis: Attempt Gemini LLM if API key present; otherwise use Heuristic Engine
    let itinerary: TripItineraryResponse | null = null;

    if (config.GEMINI_API_KEY) {
      try {
        itinerary = await this.synthesizeWithGemini({
          request,
          routeOutput,
          chargingStops,
          dhabas,
          viewpoints,
          stays,
          safetyReport,
          weatherReport,
          netEnergyKwh,
          co2SavedKg,
          energyAssessment,
          charging,
          planningPolicy,
        });
      } catch (err) {
        logger.warn({ err }, 'Gemini synthesis failed, falling back to deterministic heuristic planner');
      }
    }

    if (!itinerary) {
      itinerary = this.synthesizeHeuristicItinerary({
        request,
        routeOutput,
        chargingStops,
        dhabas,
        viewpoints,
        stays,
        safetyReport,
        weatherReport,
        netEnergyKwh,
        co2SavedKg,
        energyAssessment,
        charging,
        planningPolicy,
      });
    }

    logger.info(
      {
        durationMs: Date.now() - startTime,
        days: itinerary.days.length,
        itemsCount: itinerary.days.reduce((acc, d) => acc + d.items.length, 0),
      },
      'Multi-day itinerary synthesized successfully'
    );

    // Ensure origin/destination names and SOC are attached. Route facts (geometry, totals, maneuvers)
    // always come from the provider route, whatever the itinerary generator produced.
    if (!itinerary.originName) itinerary.originName = origin.name;
    if (!itinerary.destinationName) itinerary.destinationName = destination.name;
    itinerary.totalDistanceKm = routeOutput.totalDistanceKm;
    itinerary.totalDurationMinutes = routeOutput.totalDurationMinutes;
    itinerary.routeGeometry = { type: 'LineString', coordinates: routeOutput.coordinates };
    if (itinerary.startingSocPercent === undefined) itinerary.startingSocPercent = startingSocPercent;
    itinerary.turnByTurnManeuvers = turnByTurnManeuvers;
    // Energy confidence is the deterministic model's, never the itinerary generator's.
    itinerary.energyAssessment = energyAssessment;
    // Charging and its policy are the deterministic planner's, never the itinerary generator's.
    itinerary.charging = charging;
    itinerary.planningPolicy = planningPolicy;
    const consistency = chargingConsistencyIssues({ planningPolicy, energyAssessment, charging });
    if (consistency.length > 0) {
      throw new Error(`Inconsistent charging result: ${consistency.join('; ')}`);
    }

    return itinerary;
  }

  /**
   * Deterministic heuristic multi-day itinerary synthesizer.
   * Runs in < 50ms, obeys 100% of Zod schemas, weaves in real charging stops,
   * known places, safety advisories and rain flags. Unknown stops/weather are omitted, never invented.
   */
  public synthesizeHeuristicItinerary(params: {
    request: PlanItineraryRequest;
    routeOutput: { totalDistanceKm: number; totalDurationMinutes: number; coordinates: [number, number][] };
    chargingStops: ChargingStopRecommendation[];
    dhabas: CorridorPlaceDto[];
    viewpoints: CorridorPlaceDto[];
    stays: CorridorPlaceDto[];
    safetyReport: CorridorSafetyReportDto;
    weatherReport: CorridorWeatherReport;
    netEnergyKwh: number;
    co2SavedKg: number;
    energyAssessment: EnergyAssessment | null;
    charging: ChargingSection;
    planningPolicy: PlanningPolicy | null;
  }): TripItineraryResponse {
    const {
      request,
      routeOutput,
      chargingStops,
      dhabas,
      viewpoints,
      stays,
      safetyReport,
      weatherReport,
      netEnergyKwh,
      co2SavedKg,
    } = params;

    const totalDays = Math.max(1, Math.min(request.durationDays || 2, 7));
    const days: DayPlanDto[] = [];
    const dailyDistanceKm = Math.round(routeOutput.totalDistanceKm / totalDays);
    const dailyDriveMinutes = Math.round(routeOutput.totalDurationMinutes / totalDays);

    // SOC is shown only where it is known: the requested starting SOC at the first departure and the
    // deterministic stop's target SOC at a charging item. The itinerary's drive items are not tied to
    // the energy model, so SOC anywhere else is UNKNOWN (no heuristic drain, floor or assumed overnight
    // recharge). PETROL items carry no SOC.
    const startingSoc = request.mode === 'EV' ? request.startingSocPercent : undefined;
    const weather = weatherReport.status === 'AVAILABLE' ? weatherReport : null;
    let totalEstimatedCost = 0;

    for (let dayIndex = 1; dayIndex <= totalDays; dayIndex++) {
      const isFirstDay = dayIndex === 1;
      const isLastDay = dayIndex === totalDays;
      const dayDate = this.computeDateOffset(request.startDate || new Date().toISOString().split('T')[0], dayIndex - 1);

      const items: ItineraryItemDto[] = [];
      let currentHour = 7;
      let currentMin = 30;

      // 1. Departure or Day Start
      const depTimeSlot = this.formatTimeSlot(currentHour, currentMin, 30);
      currentMin += 30;
      // A later day starts from the previous night's known stay; without one the start point is
      // unknown, so no departure item is invented (and the origin is never reused as a stand-in).
      const previousStay = isFirstDay ? undefined : stays[(dayIndex - 2) % Math.max(1, stays.length)];
      if (isFirstDay || previousStay) {
        items.push({
          id: `item-d${dayIndex}-dep`,
          timeSlot: depTimeSlot,
          type: 'DEPARTURE',
          title: isFirstDay ? `Morning Departure from ${request.origin.name}` : `Day ${dayIndex} Expedition Start`,
          description: isFirstDay
            ? `Commence your ${request.mode === 'EV' ? 'Electric Odyssey' : 'Scenic Explorer'} road trip with optimal battery preconditioning and GPS route calibration.`
            : `Resume scenic highway corridor journey toward final checkpoints.`,
          locationName: previousStay ? previousStay.name : request.origin.name,
          coordinates: previousStay
            ? { latitude: previousStay.location.latitude, longitude: previousStay.location.longitude }
            : { latitude: request.origin.latitude, longitude: request.origin.longitude },
          durationMinutes: 30,
          estimatedCost: 0,
          socExpectedPercent: isFirstDay ? startingSoc : undefined,
        });
      }

      // 2. Morning Highway Cruise & Scenery
      currentHour += 1;
      const driveTimeSlot = this.formatTimeSlot(currentHour, currentMin, 60);
      currentHour += 1;
      items.push({
        id: `item-d${dayIndex}-drive-1`,
        timeSlot: driveTimeSlot,
        type: 'DRIVE',
        title: `Expressway & Scenic Highway Transit`,
        description: `Smooth highway transit across well-engineered road corridors with live speed telemetry and optimal cruise efficiency.`,
        locationName: `Highway Corridor Sector ${dayIndex}`,
        coordinates: {
          latitude: routeOutput.coordinates[Math.floor((routeOutput.coordinates.length * dayIndex) / (totalDays + 1))][1],
          longitude: routeOutput.coordinates[Math.floor((routeOutput.coordinates.length * dayIndex) / (totalDays + 1))][0],
        },
        durationMinutes: 60,
        estimatedCost: 200, // Tolls
      });
      totalEstimatedCost += 200;

      // 3. EV charging stops: every deterministic stop exactly once, in route order (one per day, any
      // remainder on the last day), never repeated or dropped, so each cost is counted once.
      const dayStops =
        request.mode !== 'EV' ? [] : chargingStops.slice(dayIndex - 1, isLastDay ? undefined : dayIndex);
      for (const [stopIndex, stop] of dayStops.entries()) {
        const stopFacts = this.chargingStopItemFacts(stop);
        const chargeTimeSlot = this.formatTimeSlot(currentHour, currentMin, stopFacts.durationMinutes);
        currentMin += stopFacts.durationMinutes;
        if (currentMin >= 60) {
          currentHour += Math.floor(currentMin / 60);
          currentMin %= 60;
        }
        // Known costs only: an UNKNOWN (null) charging cost is never counted as 0.
        if (stopFacts.estimatedCost !== null) totalEstimatedCost += stopFacts.estimatedCost;

        items.push({
          id: stopIndex === 0 ? `item-d${dayIndex}-charge` : `item-d${dayIndex}-charge-${stopIndex + 1}`,
          timeSlot: chargeTimeSlot,
          type: 'CHARGING_STOP',
          ...stopFacts,
        });
      }

      // 4. Authentic Highway Dhaba / Food Stop
      const matchingDhaba = dhabas[(dayIndex - 1) % Math.max(1, dhabas.length)];
      if (matchingDhaba) {
        const mealTimeSlot = this.formatTimeSlot(currentHour, currentMin, 50);
        currentMin += 50;
        if (currentMin >= 60) {
          currentHour += Math.floor(currentMin / 60);
          currentMin %= 60;
        }

        const mealCost = request.budgetTier === 'LUXURY' ? 900 : request.budgetTier === 'BUDGET' ? 350 : 550;
        totalEstimatedCost += mealCost;

        items.push({
          id: `item-d${dayIndex}-food`,
          timeSlot: mealTimeSlot,
          type: 'FOOD_STOP',
          title: `🍲 Authentic Highway Dining at ${matchingDhaba.name}`,
          description: this.placeText(
            matchingDhaba.description,
            `Specializing in ${matchingDhaba.specialtyDishes?.slice(0, 3).join(', ') || 'Local Highway Cuisine'}. Rated ${matchingDhaba.rating}★ (${matchingDhaba.cleanlinessScore}★ Hygiene).`
          ),
          locationName: matchingDhaba.name,
          coordinates: {
            latitude: matchingDhaba.location.latitude,
            longitude: matchingDhaba.location.longitude,
          },
          durationMinutes: 50,
          estimatedCost: mealCost,
          amenities: matchingDhaba.amenities,
          photoUrl: matchingDhaba.photoUrl,
        });
      }

      // 5. Afternoon Viewpoint OR Weather-Swap Logic
      const matchingViewpoint = viewpoints[(dayIndex - 1) % Math.max(1, viewpoints.length)];
      if (matchingViewpoint) {
        const vpTimeSlot = this.formatTimeSlot(currentHour, currentMin, 60);
        currentHour += 1;

        // Rain never invents an indoor alternative venue: the real viewpoint is kept and flagged.
        // Weather is attached only when weather data is available.
        const isRainy = weather !== null && (weather.hasRainWarning || weather.maxRainProbabilityPercent > 60);

        items.push({
          id: `item-d${dayIndex}-viewpoint`,
          timeSlot: vpTimeSlot,
          type: 'ATTRACTION',
          title: `🏞️ Scenic Stop: ${matchingViewpoint.name}`,
          description: this.placeText(
            matchingViewpoint.description,
            weather !== null && isRainy
              ? `Rain is likely (${weather.maxRainProbabilityPercent}% chance) along the corridor; check conditions before visiting this outdoor stop.`
              : null
          ),
          locationName: matchingViewpoint.name,
          coordinates: {
            latitude: matchingViewpoint.location.latitude,
            longitude: matchingViewpoint.location.longitude,
          },
          durationMinutes: 60,
          estimatedCost: 150,
          weather: weather
            ? {
                tempC: weather.avgTempC,
                condition: weather.overallCondition,
                rainProbabilityPercent: weather.maxRainProbabilityPercent,
                isAdverse: isRainy,
              }
            : undefined,
          amenities: matchingViewpoint.amenities,
          photoUrl: matchingViewpoint.photoUrl,
        });
        totalEstimatedCost += 150;
      }

      // 6. Evening Destination Arrival OR Hotel Check-in
      currentHour = 18;
      currentMin = 30;
      const eveningTimeSlot = this.formatTimeSlot(currentHour, currentMin, 60);

      if (isLastDay) {
        items.push({
          id: `item-d${dayIndex}-dest`,
          timeSlot: eveningTimeSlot,
          type: 'REST_STOP',
          title: `🎉 Journey Celebration & Arrival in ${request.destination.name}`,
          // No claim about range or charging: that is the deterministic energy assessment's.
          description: `Arrival at your destination after a ${routeOutput.totalDistanceKm} km road trip.`,
          locationName: request.destination.name,
          coordinates: {
            latitude: request.destination.latitude,
            longitude: request.destination.longitude,
          },
          durationMinutes: 60,
          estimatedCost: 0,
        });
      } else {
        // Overnight stay only when a known stay exists; no placeholder hotel is ever invented.
        const matchingStay = stays[(dayIndex - 1) % Math.max(1, stays.length)];
        if (matchingStay) {
          const stayCost = request.budgetTier === 'LUXURY' ? 4500 : request.budgetTier === 'BUDGET' ? 1800 : 2800;
          totalEstimatedCost += stayCost;

          items.push({
            id: `item-d${dayIndex}-hotel`,
            timeSlot: eveningTimeSlot,
            type: 'HOTEL_CHECKIN',
            title: `🏨 Overnight Stay at ${matchingStay.name}`,
            description: this.placeText(matchingStay.description),
            locationName: matchingStay.name,
            coordinates: { latitude: matchingStay.location.latitude, longitude: matchingStay.location.longitude },
            durationMinutes: 120,
            estimatedCost: stayCost,
            amenities: matchingStay.amenities,
            photoUrl: matchingStay.photoUrl,
          });
        }
      }

      // Add Scam Advisory to one item if safety alerts exist
      if (safetyReport.scamAlerts && safetyReport.scamAlerts.length > 0) {
        const alert = safetyReport.scamAlerts[(dayIndex - 1) % safetyReport.scamAlerts.length];
        const targetItem = items.find((i) => i.type === 'DRIVE' || i.type === 'ATTRACTION' || i.type === 'FOOD_STOP');
        if (targetItem) {
          targetItem.scamAdvisory = `⚠️ Tourist Advisory: ${alert.title}. Avoidance Tip: ${alert.howToAvoid}`;
        }
      }

      // Day summary
      const dayTheme =
        dayIndex === 1
          ? `Ghats Elevation Ascent & Highway Heritage Trail`
          : dayIndex === totalDays
          ? `Scenic Coastal Descent & Triumphant Arrival`
          : `Cultural Corridors, Dhabas & Hidden Viewpoints`;

      days.push({
        dayNumber: dayIndex,
        date: dayDate,
        theme: dayTheme,
        summary: `Day ${dayIndex} navigates ${dailyDistanceKm} km (${Math.round(dailyDriveMinutes / 60)}h ${dailyDriveMinutes % 60}m) through curated cultural stops, verified clean dining, and scenic highway views.`,
        distanceKm: dailyDistanceKm,
        estimatedDriveTimeMinutes: dailyDriveMinutes,
        weatherSummary: weather
          ? {
              condition: weather.overallCondition,
              avgTempC: weather.avgTempC,
              maxRainProbabilityPercent: weather.maxRainProbabilityPercent,
              rainWarning: weather.hasRainWarning,
            }
          : undefined,
        items,
      });
    }

    const tripTitle = `${request.origin.name.split(',')[0]} to ${request.destination.name.split(',')[0]} ${request.mode === 'EV' ? 'Electric Odyssey' : 'Scenic Explorer'}`;

    return {
      title: tripTitle,
      mode: request.mode,
      originName: request.origin.name,
      destinationName: request.destination.name,
      totalDays,
      totalDistanceKm: routeOutput.totalDistanceKm,
      totalDurationMinutes: routeOutput.totalDurationMinutes,
      totalEstimatedCost,
      netEnergyKwh: request.mode === 'EV' ? netEnergyKwh : undefined,
      co2SavedKg: request.mode === 'EV' ? co2SavedKg : undefined,
      startingSocPercent: request.mode === 'EV' ? request.startingSocPercent : undefined,
      safetyScore: safetyReport.overallSafetyScore,
      weatherOverview: weather
        ? `${weather.overallCondition} (${weather.avgTempC}°C avg).${weather.weatherAdvisory ? ` ${weather.weatherAdvisory}` : ''}`
        : 'Weather data unavailable',
      days,
      routeGeometry: {
        type: 'LineString',
        coordinates: routeOutput.coordinates,
      },
      energyAssessment: params.energyAssessment,
      charging: params.charging,
      planningPolicy: params.planningPolicy,
    };
  }

  /**
   * Gemini LLM prompt synthesizer (gemini-2.5-flash-lite).
   * Generates nuanced local descriptions, food recommendations, and cultural notes
   * while strictly enforcing our Zod schema.
   */
  private async synthesizeWithGemini(context: {
    request: PlanItineraryRequest;
    routeOutput: { totalDistanceKm: number; totalDurationMinutes: number; coordinates: [number, number][] };
    chargingStops: ChargingStopRecommendation[];
    dhabas: CorridorPlaceDto[];
    viewpoints: CorridorPlaceDto[];
    stays: CorridorPlaceDto[];
    safetyReport: CorridorSafetyReportDto;
    weatherReport: CorridorWeatherReport;
    netEnergyKwh: number;
    co2SavedKg: number;
    energyAssessment: EnergyAssessment | null;
    charging: ChargingSection;
    planningPolicy: PlanningPolicy | null;
  }): Promise<TripItineraryResponse | null> {
    const { request, routeOutput, chargingStops, dhabas, viewpoints, stays, safetyReport, weatherReport, netEnergyKwh, co2SavedKg } = context;

    const systemInstruction = `You are SafarAI's Master Road-Trip Architect. Generate a realistic, weather-aware multi-day itinerary in strict JSON format conforming to the provided schema.
CRITICAL RULES:
1. Output MUST be valid JSON only. Do not include markdown code blocks or explanatory text outside the JSON.
2. If weather report has rain warning (>60% rain probability), swap outdoor viewpoints for indoor cultural spots/cafés and set isSwapped: true with swapDetails.
3. If mode is EV, the only charging stops allowed are those in the provided chargingStops list, each exactly once, named exactly as given. Never add, rename or invent a charging station, charger power, cost or battery level. If chargingStops is empty, include no CHARGING_STOP item.
4. Include authentic highway dhabas aligning with dietary preferences.
5. Emphasize highway safety and integrate scam advisories.
6. energyAssessment is the authoritative result of SafarAI's deterministic energy model. Never contradict it. Unless its chargingRequirement is NOT_REQUIRED, never state or imply that charging is unnecessary, that the battery range is sufficient, or that the trip can be completed without charging. If chargingRequirement is REQUIRED and chargingStops is empty, state that charging is required but no verified charging stop could be planned.`;

    const userPrompt = JSON.stringify({
      intent: request,
      distanceKm: routeOutput.totalDistanceKm,
      durationMinutes: routeOutput.totalDurationMinutes,
      chargingStops: chargingStops.map((c) => ({
        name: c.stationName,
        powerKw: c.chargerPowerKw,
        arrivalSoc: c.arrivalSocPercent,
        targetSoc: c.targetSocPercent,
        cost: c.estimatedCost,
      })),
      // Authoritative (deterministic); null for a non-EV trip.
      energyAssessment: context.energyAssessment,
      // Runtime places (DEC-053): no seed charger claim, and a withheld description is null (UNKNOWN).
      curatedPlaces: {
        dhabas: dhabas.slice(0, 4).map((d) => ({ name: d.name, specialties: d.specialtyDishes, rating: d.rating })),
        viewpoints: viewpoints.slice(0, 3).map((v) => ({ name: v.name, desc: v.description })),
        stays: stays.slice(0, 3).map((s) => ({ name: s.name, amenities: s.amenities })),
      },
      safety: {
        score: safetyReport.overallSafetyScore,
        alerts: safetyReport.scamAlerts,
      },
      weather:
        weatherReport.status === 'AVAILABLE'
          ? {
              condition: weatherReport.overallCondition,
              avgTemp: weatherReport.avgTempC,
              maxRainProb: weatherReport.maxRainProbabilityPercent,
              hasRainWarning: weatherReport.hasRainWarning,
            }
          : 'UNAVAILABLE',
      netEnergyKwh,
      co2SavedKg,
    });

    const apiKey = process.env.GEMINI_API_KEY || config.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || config.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemInstruction}\n\nContext Data:\n${userPrompt}` }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      throw new Error(`Gemini HTTP error ${response.status}`);
    }

    const json = (await response.json()) as any;
    const candidateText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidateText) {
      throw new Error('Gemini returned empty response');
    }

    const parsedJson = JSON.parse(candidateText);
    // The model never owns route facts: geometry and totals are the provider route's.
    parsedJson.routeGeometry = {
      type: 'LineString',
      coordinates: routeOutput.coordinates,
    };
    parsedJson.totalDistanceKm = routeOutput.totalDistanceKm;
    parsedJson.energyAssessment = context.energyAssessment;
    parsedJson.charging = context.charging;
    parsedJson.planningPolicy = context.planningPolicy;

    const validated = TripItineraryResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      logger.warn({ error: validated.error.format() }, 'Gemini response failed Zod schema validation; falling back to heuristic planner');
      return null;
    }

    return this.enforceDeterministicCharging(validated.data, context.chargingStops, context.energyAssessment);
  }

  /** Maximum distance between an AI charging item and the deterministic stop it names. */
  private static readonly AI_CHARGING_STOP_MATCH_KM = 1;

  /**
   * Narrative that claims charging is unnecessary. Best-effort: it catches the common phrasings so a
   * contradiction of the deterministic assessment falls back to the deterministic planner; it cannot
   * prove that arbitrary free text is consistent (a structured notice is a Step 3.3 contract item).
   */
  private static readonly NO_CHARGING_CLAIMS: RegExp[] = [
    /\bno (?:need (?:for|to) (?:re)?charg\w*|(?:re)?charg\w*(?: stops?)? (?:is |are )?(?:needed|required|necessary))\b/i,
    /\b(?:doesn't|does not|won't|will not|don't|do not|wouldn't|would not) (?:need|require) (?:to (?:re)?charge|(?:any |a )?(?:re)?charg\w*)/i,
    /\bwithout (?:any |a )?(?:need(?:ing)? to )?(?:re)?charg(?:e|ing)\b/i,
    /\bcharging (?:is |are )?(?:not |un)(?:needed|necessary|required)\b/i,
    /\bon a single charge\b/i,
    /\bsufficient (?:range|charge|battery)\b/i,
  ];

  /**
   * The deterministic planner owns charging (DEC-050). The AI itinerary is accepted only if:
   * - its CHARGING_STOP items correspond one-to-one to the deterministic stops (same station name,
   *   within AI_CHARGING_STOP_MATCH_KM): no invented, duplicated or dropped stop. Each matched item's
   *   station facts, cost, power, SOC and duration are then rewritten from the deterministic record;
   * - for an EV trip whose requirement is not NOT_REQUIRED, no narrative claims charging is unnecessary.
   * Model-written SOC and charger power outside verified stops are dropped (UNKNOWN), and the total
   * cost is recomputed from the items. Otherwise it returns null and the caller uses the deterministic heuristic planner. Nothing is
   * repaired by inventing a stop.
   */
  private enforceDeterministicCharging(
    itinerary: TripItineraryResponse,
    stops: ChargingStopRecommendation[],
    energyAssessment: EnergyAssessment | null
  ): TripItineraryResponse | null {
    const unmatched = new Set(stops);
    for (const day of itinerary.days) {
      for (const [i, item] of day.items.entries()) {
        if (item.type !== 'CHARGING_STOP') continue;
        const stop = [...unmatched].find(
          (s) =>
            s.stationName === item.locationName.trim() &&
            TopographicSynthesizer.calculateHaversineDistanceKm(
              s.latitude,
              s.longitude,
              item.coordinates.latitude,
              item.coordinates.longitude
            ) <= AiPlanningService.AI_CHARGING_STOP_MATCH_KM
        );
        if (!stop) {
          logger.warn({ itemId: item.id }, 'Gemini itinerary contains an unverified charging stop; using the deterministic planner');
          return null;
        }
        unmatched.delete(stop);
        day.items[i] = { ...item, ...this.chargingStopItemFacts(stop) };
      }
    }
    if (unmatched.size > 0) {
      logger.warn({ missing: unmatched.size }, 'Gemini itinerary omits planned charging stops; using the deterministic planner');
      return null;
    }

    // SOC, charger power and the EV_CHARGING amenity are charging facts: outside a verified stop the
    // model cannot know them (DEC-053), so they are dropped there.
    for (const day of itinerary.days) {
      day.items = day.items.map((item) =>
        item.type === 'CHARGING_STOP'
          ? item
          : {
              ...item,
              socExpectedPercent: undefined,
              chargingPowerKw: undefined,
              amenities: item.amenities?.filter((amenity) => amenity !== 'EV_CHARGING'),
            }
      );
    }
    // The total is the sum of the known item costs, so each deterministic charging cost counts exactly
    // once (as in the heuristic planner), never alongside a model-written charging estimate. An UNKNOWN
    // (null) cost is left out, never counted as 0.
    itinerary.totalEstimatedCost = itinerary.days.reduce(
      (sum, d) => sum + d.items.reduce((daySum, item) => daySum + (item.estimatedCost === null ? 0 : item.estimatedCost), 0),
      0
    );

    // Keyed on the deterministic assessment (null only for a non-EV trip), never on the model's `mode`.
    if (energyAssessment !== null && energyAssessment.chargingRequirement !== 'NOT_REQUIRED') {
      const narrative = [
        itinerary.title,
        itinerary.weatherOverview,
        ...itinerary.days.flatMap((d) => [d.theme, d.summary, ...d.items.flatMap((it) => [it.title, it.description])]),
      ];
      if (narrative.some((text) => AiPlanningService.NO_CHARGING_CLAIMS.some((claim) => claim.test(text)))) {
        logger.warn('Gemini itinerary contradicts the deterministic charging assessment; using the deterministic planner');
        return null;
      }
    }
    return itinerary;
  }

  /**
   * Item text built from a place: its description, when known, then the given facts. A withheld
   * description (null = UNKNOWN, DEC-053) is left out, never replaced by invented text.
   */
  private placeText(description: string | null, ...facts: (string | null)[]): string {
    return [description, ...facts].filter((part): part is string => part !== null).join(' ');
  }

  /** Display and cost facts of a charging item, all taken from the deterministic stop record. */
  private chargingStopItemFacts(stop: ChargingStopRecommendation) {
    return {
      title: `⚡ High-Power EV Fast Charge at ${stop.stationName}`,
      description: `Plug in at ${stop.networkName} (${stop.chargerPowerKw} kW ${stop.connectorType}). Two-stage BMS taper simulation recharges battery from ${stop.arrivalSocPercent}% to ${stop.targetSocPercent}%.`,
      locationName: stop.stationName,
      coordinates: { latitude: stop.latitude, longitude: stop.longitude },
      // null = UNKNOWN cost (no known tariff); never 0.
      estimatedCost: stop.estimatedCost === null ? null : Math.round(stop.estimatedCost),
      socExpectedPercent: stop.targetSocPercent,
      chargingPowerKw: stop.chargerPowerKw,
      durationMinutes: Math.max(5, stop.estimatedChargeMinutes),
      amenities: ['EV_CHARGING'],
    };
  }

  /**
   * Helper to format time slot string (e.g., 08:30 AM - 09:15 AM)
   */
  private formatTimeSlot(startHour: number, startMin: number, durationMinutes: number): string {
    const endTotalMin = startHour * 60 + startMin + durationMinutes;
    const endHour = Math.floor(endTotalMin / 60);
    const endMin = endTotalMin % 60;

    const formatTime = (h: number, m: number) => {
      const period = h >= 12 && h < 24 ? 'PM' : 'AM';
      const displayHour = h % 12 === 0 ? 12 : h % 12;
      const displayMin = m < 10 ? `0${m}` : `${m}`;
      return `${displayHour < 10 ? `0${displayHour}` : displayHour}:${displayMin} ${period}`;
    };

    return `${formatTime(startHour, startMin)} - ${formatTime(endHour, endMin)}`;
  }

  /**
   * Computes date offset (YYYY-MM-DD + days)
   */
  private computeDateOffset(baseDateStr: string, offsetDays: number): string {
    try {
      const d = new Date(baseDateStr);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().split('T')[0];
    } catch {
      return baseDateStr;
    }
  }

  /**
   * Live HUD maneuvers from the provider route's own validated steps, in order, across all legs.
   * Missing instruction or road name stays null; a maneuver the HUD vocabulary cannot represent
   * exactly is UNKNOWN. No steps → an empty list. Nothing is composed or defaulted.
   */
  private convertStepsToManeuvers(route: RouteResult): TurnByTurnManeuverDto[] {
    const legacyType = (maneuver: RouteStep['maneuver']): TurnByTurnManeuverDto['maneuverType'] => {
      const { type, modifier } = maneuver;
      const leftward = modifier === 'LEFT' || modifier === 'SLIGHT_LEFT' || modifier === 'SHARP_LEFT';
      const rightward = modifier === 'RIGHT' || modifier === 'SLIGHT_RIGHT' || modifier === 'SHARP_RIGHT';
      switch (type) {
        case 'TURN':
          if (leftward) return ManeuverTypeEnum.TURN_LEFT;
          if (rightward) return ManeuverTypeEnum.TURN_RIGHT;
          if (modifier === 'STRAIGHT') return ManeuverTypeEnum.STRAIGHT;
          if (modifier === 'UTURN') return ManeuverTypeEnum.U_TURN;
          return ManeuverTypeEnum.UNKNOWN;
        case 'CONTINUE':
          return modifier === null || modifier === 'STRAIGHT' ? ManeuverTypeEnum.STRAIGHT : ManeuverTypeEnum.UNKNOWN;
        case 'UTURN':
          return ManeuverTypeEnum.U_TURN;
        case 'ROUNDABOUT':
          return ManeuverTypeEnum.ROUNDABOUT;
        case 'OFF_RAMP':
          return ManeuverTypeEnum.EXIT_RAMP;
        default:
          return ManeuverTypeEnum.UNKNOWN;
      }
    };

    return route.legs
      .flatMap((leg) => leg.steps)
      .map((step) => ({
        instruction: step.instruction,
        maneuverType: legacyType(step.maneuver),
        distanceMeters: step.distanceMeters,
        roadName: step.roadName,
      }));
  }

  /**
   * The itinerary's planning policy: the configured defaults, all SYSTEM_DEFAULT (the request has no
   * policy fields). Invalid defaults are a configuration defect, not a client error.
   */
  private resolveDefaultPolicy(): PlanningPolicy {
    const resolution = resolvePlanningPolicy({}, this.policyDefaults);
    if (!resolution.ok) {
      throw new Error(`Planning policy could not be resolved: ${resolution.issues.map((i) => i.message).join('; ')}`);
    }
    return resolution.policy;
  }

  /** Runs the energy model; rejected inputs become the standard 400 error, never an estimate. */
  private simulateOrReject(params: RangePredictorParams): ReturnType<typeof RangePredictor.simulateRoute> {
    try {
      return RangePredictor.simulateRoute(params);
    } catch (err) {
      if (err instanceof InvalidEnergyInputError) throw new BadRequestError(err.message, { issues: err.issues });
      throw err;
    }
  }

  /**
   * EV planning needs the real battery capacity and starting SOC. They are never defaulted.
   */
  private requireEvInputs(
    batteryCapacityKwh: number | undefined,
    startingSocPercent: number | undefined
  ): { batteryCapacityKwh: number; startingSocPercent: number } {
    if (batteryCapacityKwh === undefined || startingSocPercent === undefined) {
      throw new BadRequestError('EV itinerary planning requires batteryCapacityKwh and startingSocPercent');
    }
    return { batteryCapacityKwh, startingSocPercent };
  }
}

export const aiPlanningService = new AiPlanningService();
