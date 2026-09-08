import { RoutePlanRequest, RoutePlanResponse, ConnectorType } from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import { RangePredictor } from '../domain/prediction/range-predictor.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';

export class RouteService {
  /**
   * Plans an energy-aware EV route considering terrain elevation, speed drag,
   * thermal efficiency, HVAC demand, and recommends charging corridor stops.
   */
  public async planRoute(params: RoutePlanRequest): Promise<RoutePlanResponse> {
    let usableBatteryCapacity = params.batteryCapacityKwh * 0.92; // Default 92% usable
    let baseConsumption = params.baseConsumptionKwhKm;
    let initialSoc = params.currentSocPercent;
    let preferredConnector: ConnectorType = 'CCS2';

    // If vehicleId provided, lookup vehicle specs from DB
    if (params.vehicleId) {
      try {
        const vehicle = await prisma.vehicle.findUnique({
          where: { id: params.vehicleId },
        });

        if (vehicle) {
          usableBatteryCapacity = Number(vehicle.usableCapacityKwh) > 0
            ? Number(vehicle.usableCapacityKwh)
            : Number(vehicle.batteryCapacityKwh) * 0.92;
          baseConsumption = Number(vehicle.baseConsumptionKwhKm);
          initialSoc = Number(vehicle.currentSocPercent);
          preferredConnector = vehicle.preferredConnector as ConnectorType;
        }
      } catch {
        // Fallback to provided params if database is disconnected
      }
    }

    // 1. Fetch resilient 3D route geometry and elevation steps
    const routeOutput = await ResilientRoutingProvider.getRouteWithElevations(
      params.origin,
      params.destination
    );

    // 2. Simulate battery range and degradation steps
    const simulation = RangePredictor.simulateRoute({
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

    // 3. Discover corridor charging stations if SOC approaches or drops below reserve
    const chargingStops = await CorridorFinder.findChargingStops({
      waypoints: simulation.waypoints,
      coordinates: routeOutput.coordinates,
      usableBatteryCapacityKwh: usableBatteryCapacity,
      safetyMarginPercent: params.safetyMarginPercent,
      isChargingRequired: simulation.isChargingRequired,
      preferredConnector,
    });

    return {
      totalDistanceKm: simulation.totalDistanceKm,
      totalDurationMinutes: simulation.totalDurationMinutes,
      netEnergyConsumedKwh: simulation.netEnergyConsumedKwh,
      departureSocPercent: simulation.departureSocPercent,
      projectedArrivalSocPercent: simulation.projectedArrivalSocPercent,
      isChargingRequired: simulation.isChargingRequired,
      chargingStops,
      elevationProfile: {
        totalElevationGainMeters: simulation.elevationSummary.totalGainMeters,
        totalElevationLossMeters: simulation.elevationSummary.totalLossMeters,
        maxElevationMeters: simulation.elevationSummary.maxElevationMeters,
        minElevationMeters: simulation.elevationSummary.minElevationMeters,
      },
      waypoints: simulation.waypoints,
      routePolylineGeoJson: {
        type: 'LineString',
        coordinates: routeOutput.coordinates,
      },
      breakdown: simulation.breakdown,
    };
  }
}

export const routeService = new RouteService();
