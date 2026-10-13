import {
  ChargingStopRecommendation,
  RoutePlanRequest,
  RoutePlanResponse,
  VehicleConnectorCompatibility,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import {
  InvalidEnergyInputError,
  RangePredictor,
  type RangePredictorParams,
} from '../domain/prediction/range-predictor.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';

export class RouteService {
  /**
   * Plans an energy-aware EV route considering terrain elevation, speed drag,
   * thermal efficiency, HVAC demand, and recommends charging corridor stops.
   */
  public async planRoute(params: RoutePlanRequest): Promise<RoutePlanResponse> {
    let usableBatteryCapacity: number | undefined =
      params.batteryCapacityKwh !== undefined ? params.batteryCapacityKwh * 0.92 : undefined; // 92% usable
    let baseConsumption = params.baseConsumptionKwhKm;
    let initialSoc = params.currentSocPercent;
    // No stored or requested fact establishes the vehicle's supported connectors: `Vehicle.preferredConnector`
    // is a preference that defaults to CCS2 in the database, indistinguishable from a verified value and
    // never the full supported set (DEC-049). Compatibility stays UNKNOWN, so no stop is recommended.
    const vehicleCompatibility: VehicleConnectorCompatibility = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };

    // If vehicleId provided, the stored vehicle supplies the vehicle facts.
    if (params.vehicleId) {
      let vehicle;
      try {
        vehicle = await prisma.vehicle.findUnique({
          where: { id: params.vehicleId },
        });
      } catch {
        // Never plan on assumed vehicle facts when the lookup could not be completed.
        throw new ServiceUnavailableError('VEHICLES_UNAVAILABLE', 'Vehicle data is temporarily unavailable');
      }

      if (!vehicle) {
        throw new NotFoundError('Vehicle', params.vehicleId);
      }

      usableBatteryCapacity = Number(vehicle.usableCapacityKwh) > 0
        ? Number(vehicle.usableCapacityKwh)
        : Number(vehicle.batteryCapacityKwh) * 0.92;
      baseConsumption = Number(vehicle.baseConsumptionKwhKm);
      initialSoc = Number(vehicle.currentSocPercent);
    }

    const missing: string[] = [];
    if (usableBatteryCapacity === undefined) missing.push('batteryCapacityKwh');
    if (baseConsumption === undefined) missing.push('baseConsumptionKwhKm');
    if (initialSoc === undefined) missing.push('currentSocPercent');
    if (usableBatteryCapacity === undefined || baseConsumption === undefined || initialSoc === undefined) {
      throw new BadRequestError(
        `Route planning requires a vehicleId or explicit vehicle facts; missing: ${missing.join(', ')}`
      );
    }

    // 1. Canonical provider route (throws ROUTE_PROVIDER_UNAVAILABLE / NO_ROUTE_FOUND /
    //    INVALID_PROVIDER_RESPONSE / PROVIDER_NOT_CONFIGURED) plus elevation when available
    const routeOutput = await ResilientRoutingProvider.getRouteWithElevations(
      params.origin,
      params.destination
    );

    // 2. Simulate battery range and degradation steps (invalid inputs → 400, never an estimate)
    const simulation = simulateOrReject({
      usableBatteryCapacityKwh: usableBatteryCapacity,
      currentSocPercent: initialSoc,
      baseConsumptionKwhKm: baseConsumption,
      ambientTemperatureC: params.ambientTemperatureC,
      hvacActive: params.hvacActive,
      targetCabinTempC: params.targetCabinTempC,
      payloadKg: params.payloadKg,
      steps: routeOutput.steps,
      safetyMarginPercent: params.safetyMarginPercent,
    });

    // 3. Corridor charging stops. Only known compatibility can yield stops this response can show, so
    //    the station query runs only then (never today, DEC-049); otherwise there are no stops and the
    //    charging need stays visible through `energyAssessment`.
    let chargingStops: ChargingStopRecommendation[] = [];
    if (CorridorFinder.canRecommendStops(vehicleCompatibility)) {
      const charging = await CorridorFinder.findChargingStops({
        origin: params.origin,
        waypoints: simulation.waypoints,
        stepNetEnergyKwh: simulation.stepNetEnergyKwh,
        stepRegenerationKwh: simulation.stepRegenerationKwh,
        departureSocPercent: simulation.departureSocPercent,
        coordinates: routeOutput.coordinates,
        usableBatteryCapacityKwh: usableBatteryCapacity,
        safetyMarginPercent: params.safetyMarginPercent,
        vehicleCompatibility,
      });
      // The stops this response needs depend on station data: a failed query blocks them. An empty
      // list would read as "no stations", so the failure is a 503 instead.
      if (charging.outcome === 'UNAVAILABLE') {
        throw new ServiceUnavailableError(charging.reason, 'Charging station data is temporarily unavailable');
      }
      chargingStops = CorridorFinder.toLegacyStops(charging);
    }

    return {
      // Route facts come from the validated provider route, never from energy-step sums.
      totalDistanceKm: routeOutput.totalDistanceKm,
      totalDurationMinutes: routeOutput.totalDurationMinutes,
      netEnergyConsumedKwh: simulation.netEnergyConsumedKwh,
      departureSocPercent: simulation.departureSocPercent,
      projectedArrivalSocPercent: simulation.projectedArrivalSocPercent,
      // Decided only when terrain is modelled; null = UNKNOWN, never "no charging needed".
      isChargingRequired:
        simulation.energyAssessment.chargingRequirement === 'UNKNOWN'
          ? null
          : simulation.energyAssessment.chargingRequirement === 'REQUIRED',
      energyAssessment: simulation.energyAssessment,
      chargingStops,
      // null = elevation UNAVAILABLE; the energy figures then exclude terrain.
      elevationProfile: simulation.elevationSummary
        ? {
            totalElevationGainMeters: simulation.elevationSummary.totalGainMeters,
            totalElevationLossMeters: simulation.elevationSummary.totalLossMeters,
            maxElevationMeters: simulation.elevationSummary.maxElevationMeters,
            minElevationMeters: simulation.elevationSummary.minElevationMeters,
          }
        : null,
      waypoints: simulation.waypoints,
      routePolylineGeoJson: {
        type: 'LineString',
        coordinates: routeOutput.coordinates,
      },
      breakdown: simulation.breakdown,
    };
  }
}

/** Runs the energy model, translating rejected inputs into the standard 400 error contract. */
function simulateOrReject(params: RangePredictorParams): ReturnType<typeof RangePredictor.simulateRoute> {
  try {
    return RangePredictor.simulateRoute(params);
  } catch (err) {
    if (err instanceof InvalidEnergyInputError) throw new BadRequestError(err.message, { issues: err.issues });
    throw err;
  }
}

export const routeService = new RouteService();
