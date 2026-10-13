import {
  ARCHITECTURE_POLICY_DEFAULTS,
  chargingConsistencyIssues,
  legacyChargingStopsFromSection,
  resolvePlanningPolicy,
  type PlanningPolicy,
  type PlanningPolicyDefaults,
  type PlanningPolicyRequest,
  type RoutePlanRequest,
  type RoutePlanResponse,
  type VehicleConnectorCompatibility,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import {
  InvalidEnergyInputError,
  RangePredictor,
  type RangePredictorParams,
} from '../domain/prediction/range-predictor.js';
import { planChargingSection } from '../domain/routing/charging-section.js';

export class RouteService {
  /** @param policyDefaults The configured planning policy defaults (ARCHITECTURE §8 baseline). */
  constructor(private readonly policyDefaults: PlanningPolicyDefaults = ARCHITECTURE_POLICY_DEFAULTS) {}

  /**
   * Plans an energy-aware EV route considering terrain elevation, speed drag,
   * thermal efficiency, HVAC demand, and plans charging along the corridor (DEC-051).
   */
  public async planRoute(params: RoutePlanRequest): Promise<RoutePlanResponse> {
    // The resolved policy supplies the reserve and charging target to every calculation below.
    const policy = resolveRoutePolicy(params, this.policyDefaults);

    let usableBatteryCapacity: number | undefined =
      params.batteryCapacityKwh !== undefined ? params.batteryCapacityKwh * 0.92 : undefined; // 92% usable
    let baseConsumption = params.baseConsumptionKwhKm;
    let initialSoc = params.currentSocPercent;
    // No stored or requested fact establishes the vehicle's supported connectors: `Vehicle.preferredConnector`
    // is a preference that defaults to CCS2 in the database, indistinguishable from a verified value and
    // never the full supported set (DEC-049). Compatibility stays UNKNOWN, so stations are listed as
    // candidates and no stop is recommended (DEC-051).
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
      safetyMarginPercent: policy.minimumArrivalSocPercent.value,
    });

    // 3. Charging (DEC-051): always a canonical section. A failed station query is FAILED inside the
    //    section; the route and energy results are kept and the response stays 200.
    const charging = await planChargingSection({
      energyAssessment: simulation.energyAssessment,
      policy,
      vehicleCompatibility,
      planner: {
        origin: params.origin,
        waypoints: simulation.waypoints,
        stepNetEnergyKwh: simulation.stepNetEnergyKwh,
        stepRegenerationKwh: simulation.stepRegenerationKwh,
        departureSocPercent: simulation.departureSocPercent,
        coordinates: routeOutput.coordinates,
        usableBatteryCapacityKwh: usableBatteryCapacity,
      },
    });
    const chargingStops = legacyChargingStopsFromSection(charging);
    const consistency = chargingConsistencyIssues({
      planningPolicy: policy,
      energyAssessment: simulation.energyAssessment,
      charging,
      chargingStops,
    });
    if (consistency.length > 0) {
      throw new Error(`Inconsistent charging result: ${consistency.join('; ')}`);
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
      planningPolicy: policy,
      charging,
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

/**
 * The route request's planning policy (DEC-051). Only values the caller sent are passed on, so each
 * resolves as USER_SELECTED and every omitted threshold as SYSTEM_DEFAULT. A reserve above the default
 * target arrival SOC with no target sent takes the reserve as the target (the user's own number), so a
 * stricter reserve is never rejected for a default the user did not choose. Active HVAC without a
 * cabin temperature, or an inconsistent policy, is a 400.
 */
export function resolveRoutePolicy(params: RoutePlanRequest, defaults: PlanningPolicyDefaults): PlanningPolicy {
  const request: PlanningPolicyRequest = { hvacActive: params.hvacActive };
  if (params.targetCabinTempC !== undefined) request.targetCabinTempC = params.targetCabinTempC;
  if (params.safetyMarginPercent !== undefined) request.minimumArrivalSocPercent = params.safetyMarginPercent;
  if (params.targetArrivalSocPercent !== undefined) {
    request.targetArrivalSocPercent = params.targetArrivalSocPercent;
  } else if (params.safetyMarginPercent !== undefined && params.safetyMarginPercent > defaults.targetArrivalSocPercent) {
    request.targetArrivalSocPercent = params.safetyMarginPercent;
  }
  const resolution = resolvePlanningPolicy(request, defaults);
  if (resolution.ok) return resolution.policy;
  if (resolution.issues.some((i) => i.source !== 'REQUEST')) {
    // A configuration defect, not a client error.
    throw new Error(`Planning policy could not be resolved: ${resolution.issues.map((i) => i.message).join('; ')}`);
  }
  throw new BadRequestError('Invalid planning policy', { issues: resolution.issues });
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
