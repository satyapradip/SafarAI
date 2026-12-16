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
  type PlannedVehicleInputs,
} from '@safarai/types';
import { config } from '../config/index.js';
import { BadRequestError, UnauthorizedError } from '../middleware/error.middleware.js';
import { vehicleService, type VehicleActor } from './vehicle.service.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import {
  InvalidEnergyInputError,
  RangePredictor,
  type RangePredictorParams,
} from '../domain/prediction/range-predictor.js';
import { planChargingSection } from '../domain/routing/charging-section.js';
import { requestedVehicleCompatibility } from '../domain/routing/connector-compatibility.js';

export class RouteService {
  /** @param policyDefaults The configured planning policy defaults (ARCHITECTURE §8 baseline). */
  constructor(private readonly policyDefaults: PlanningPolicyDefaults = ARCHITECTURE_POLICY_DEFAULTS) {}

  /**
   * Plans an energy-aware EV route considering terrain elevation, speed drag,
   * thermal efficiency, HVAC demand, and plans charging along the corridor (DEC-051).
   *
   * @param actor The authenticated caller. Required when `params.vehicleId` is given: a stored vehicle is
   *   used only if the caller may access it under the vehicle rules (R1-A/R1-B). Explicit vehicle facts
   *   need no account.
   */
  public async planRoute(params: RoutePlanRequest, actor?: VehicleActor): Promise<RoutePlanResponse> {
    // The resolved policy supplies the reserve and charging target to every calculation below.
    const policy = resolveRoutePolicy(params, this.policyDefaults);

    // R1-G5 (D5): every vehicle input is either given for this plan, read from the caller's own vehicle
    // (rated capacity only) or a labelled planning assumption/estimate. Nothing is silently defaulted.
    let ratedCapacity: PlannedVehicleInputs['ratedCapacityKwh'] | null =
      params.batteryCapacityKwh !== undefined ? { value: params.batteryCapacityKwh, source: 'USER_PROVIDED' } : null;
    // Only connectors the caller states count (DEC-052); absent = UNKNOWN. `Vehicle.preferredConnector`
    // is a preference that defaults to CCS2 in the database, indistinguishable from a verified value and
    // never the full supported set (DEC-049), so it is never used, even with a vehicleId.
    const vehicleCompatibility: VehicleConnectorCompatibility = requestedVehicleCompatibility(params.supportedConnectors);

    // If vehicleId provided, a stored vehicle the caller may access supplies the vehicle facts. Another
    // user's vehicle answers 404 like a missing one, and no other vehicle is ever substituted. A failed
    // lookup is VEHICLES_UNAVAILABLE: never plan on assumed vehicle facts (R1-B).
    if (params.vehicleId) {
      if (!actor) {
        throw new UnauthorizedError('Sign in to plan with a saved vehicle, or provide the vehicle facts explicitly');
      }
      const vehicle = await vehicleService.getAccessibleVehicle(params.vehicleId, actor, 'READ');

      // Only the stored rated capacity is used (no schema default exists for it). The stored SOC (schema
      // default 80, never updated), consumption (schema default 0.150) and usable capacity (unknown origin)
      // cannot be told apart from real values, so they are never used.
      if (!ratedCapacity) {
        ratedCapacity = { value: Number(vehicle.batteryCapacityKwh), source: 'SAVED_VEHICLE' };
      }
    }

    const missing: string[] = [];
    if (!ratedCapacity) missing.push('batteryCapacityKwh');
    if (params.currentSocPercent === undefined) missing.push('currentSocPercent');
    if (!ratedCapacity || params.currentSocPercent === undefined) {
      throw new BadRequestError(
        `Route planning requires the starting battery level and a battery capacity (or one of your saved vehicles); missing: ${missing.join(', ')}`,
        { reason: 'EV_INPUT_REQUIRED', missing }
      );
    }

    const vehicleInputs: PlannedVehicleInputs = {
      startingSocPercent: { value: params.currentSocPercent, source: 'USER_PROVIDED' },
      ratedCapacityKwh: ratedCapacity,
      usableCapacityKwh: {
        value: Number((ratedCapacity.value * config.USABLE_CAPACITY_FRACTION).toFixed(2)),
        source: 'PLANNING_ASSUMPTION',
        usableFraction: config.USABLE_CAPACITY_FRACTION,
      },
      consumptionKwhPerKm:
        params.baseConsumptionKwhKm !== undefined
          ? { value: params.baseConsumptionKwhKm, source: 'USER_PROVIDED' }
          : { value: config.PLANNING_CONSUMPTION_ESTIMATE_KWH_PER_KM, source: 'PLANNING_ESTIMATE' },
    };
    const usableBatteryCapacity = vehicleInputs.usableCapacityKwh.value;
    const baseConsumption = vehicleInputs.consumptionKwhPerKm.value;
    const initialSoc = vehicleInputs.startingSocPercent.value;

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
      vehicleInputs,
      departureSocPercent: simulation.departureSocPercent,
      projectedArrivalSocPercent: simulation.projectedArrivalSocPercent,
      belowReserveEstimate: simulation.belowReserveEstimate,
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
export type RoutePolicyParams = Pick<
  RoutePlanRequest,
  'hvacActive' | 'targetCabinTempC' | 'safetyMarginPercent' | 'targetArrivalSocPercent'
>;

export function resolveRoutePolicy(
  params: RoutePolicyParams,
  defaults: PlanningPolicyDefaults
): PlanningPolicy {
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
