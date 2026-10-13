import type { EnergyAssessment, RouteWaypoint } from '@safarai/types';

export interface RouteStepInput {
  distanceKm: number;
  durationMinutes: number;
  averageSpeedKmh: number;
  /** null = elevation UNAVAILABLE; never estimated (DEC-048). */
  startElevationMeters: number | null;
  endElevationMeters: number | null;
  startCoordinate: [number, number]; // [lon, lat]
  endCoordinate: [number, number];
}

export interface RangePredictorParams {
  usableBatteryCapacityKwh: number;
  currentSocPercent: number;
  baseConsumptionKwhKm: number;
  ambientTemperatureC: number;
  hvacActive: boolean;
  /** Required while `hvacActive`; unused otherwise. */
  targetCabinTempC?: number;
  payloadKg: number;
  steps: RouteStepInput[];
  safetyMarginPercent?: number;
}

/** One rejected energy input: the parameter path and why it is invalid. */
export interface EnergyInputIssue {
  field: string;
  message: string;
}

/**
 * The energy inputs cannot produce a meaningful estimate (non-finite, wrong sign or out of their
 * physical range). Thrown before any calculation: invalid inputs are rejected, never clamped into a
 * valid-looking SOC or charging decision. Callers map it to their 400 contract.
 */
export class InvalidEnergyInputError extends Error {
  constructor(public readonly issues: EnergyInputIssue[]) {
    super(`Invalid energy input: ${issues.map((i) => `${i.field} (${i.message})`).join(', ')}`);
    this.name = 'InvalidEnergyInputError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Domain bounds of the energy inputs. Each one is a physical or contract limit, not a tuning value:
 * - SOC is a percentage of usable capacity: 0..100 inclusive.
 * - Usable capacity and base consumption must be > 0 (a zero divides SOC by zero or makes travel free).
 * - Payload, distance and duration are amounts: >= 0 (zero is legitimate).
 * - Ambient temperature: -60..60 °C, the range of `ambientTemperatureInputSchema` (plan/energy.ts).
 * - Target cabin temperature: 16..30 °C, the range of the HVAC input contracts; only checked when HVAC
 *   is active, because it is not used otherwise.
 * - Reserve (safety margin) is an SOC percentage: 0..100.
 */
const AMBIENT_TEMPERATURE_RANGE_C = [-60, 60] as const;
const CABIN_TEMPERATURE_RANGE_C = [16, 30] as const;

/**
 * Pure check of every numeric input `simulateRoute` uses. Returns all issues (empty = valid); it
 * performs no I/O and changes nothing.
 */
export function validateEnergyInputs(params: RangePredictorParams): EnergyInputIssue[] {
  const issues: EnergyInputIssue[] = [];
  const finite = (field: string, value: unknown): value is number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      issues.push({ field, message: 'must be a finite number' });
      return false;
    }
    return true;
  };
  const positive = (field: string, value: unknown) => {
    if (finite(field, value) && value <= 0) issues.push({ field, message: 'must be greater than 0' });
  };
  const nonNegative = (field: string, value: unknown) => {
    if (finite(field, value) && value < 0) issues.push({ field, message: 'must not be negative' });
  };
  const within = (field: string, value: unknown, [min, max]: readonly [number, number]) => {
    if (finite(field, value) && (value < min || value > max)) {
      issues.push({ field, message: `must be between ${min} and ${max}` });
    }
  };

  positive('usableBatteryCapacityKwh', params.usableBatteryCapacityKwh);
  within('currentSocPercent', params.currentSocPercent, [0, 100]);
  positive('baseConsumptionKwhKm', params.baseConsumptionKwhKm);
  within('ambientTemperatureC', params.ambientTemperatureC, AMBIENT_TEMPERATURE_RANGE_C);
  if (typeof params.hvacActive !== 'boolean') {
    issues.push({ field: 'hvacActive', message: 'must be a boolean' });
  } else if (params.hvacActive) {
    within('targetCabinTempC', params.targetCabinTempC, CABIN_TEMPERATURE_RANGE_C);
  }
  nonNegative('payloadKg', params.payloadKg);
  if (params.safetyMarginPercent !== undefined) {
    within('safetyMarginPercent', params.safetyMarginPercent, [0, 100]);
  }

  if (!Array.isArray(params.steps)) {
    issues.push({ field: 'steps', message: 'must be an array' });
    return issues;
  }
  let totalDistanceKm = 0;
  const issuesBeforeSteps = issues.length;
  params.steps.forEach((step, i) => {
    const at = `steps.${i}`;
    // Checked before any property is read, so a malformed entry is an input issue, not a TypeError.
    if (typeof step !== 'object' || step === null || Array.isArray(step)) {
      issues.push({ field: at, message: 'must be a route step object' });
      return;
    }
    nonNegative(`${at}.distanceKm`, step.distanceKm);
    nonNegative(`${at}.durationMinutes`, step.durationMinutes);
    nonNegative(`${at}.averageSpeedKmh`, step.averageSpeedKmh);
    if (Number.isFinite(step.distanceKm) && step.distanceKm > 0) {
      totalDistanceKm += step.distanceKm;
      // Distance covered in no time, or at no speed, is not a drivable segment: zero duration drops its
      // HVAC energy and zero speed is not a driving condition the drag model can describe.
      if (step.durationMinutes === 0) {
        issues.push({ field: `${at}.durationMinutes`, message: 'must be greater than 0 when the step has distance' });
      }
      if (step.averageSpeedKmh === 0) {
        issues.push({ field: `${at}.averageSpeedKmh`, message: 'must be greater than 0 when the step has distance' });
      }
    }
    for (const key of ['startElevationMeters', 'endElevationMeters'] as const) {
      // null = elevation unavailable (DEC-048); a present value must be a real number.
      if (step[key] !== null) finite(`${at}.${key}`, step[key]);
    }
    for (const key of ['startCoordinate', 'endCoordinate'] as const) {
      const c = step[key];
      if (!Array.isArray(c) || c.length !== 2) {
        issues.push({ field: `${at}.${key}`, message: 'must be a [longitude, latitude] pair' });
        continue;
      }
      within(`${at}.${key}.0`, c[0], [-180, 180]);
      within(`${at}.${key}.1`, c[1], [-90, 90]);
    }
  });
  // No drivable distance would yield a "successful" zero-energy estimate with arrival SOC = start SOC.
  // Reported only when no step is individually invalid, so the cause is not hidden.
  if (issues.length === issuesBeforeSteps && totalDistanceKm === 0) {
    issues.push({ field: 'steps', message: 'must cover a positive driving distance' });
  }
  return issues;
}

// Physical and Heuristic Mathematical Constants (Transparent & Documented)
export const VEHICLE_BASE_MASS_KG = 1650; // Standard medium C-segment EV base curb weight
export const GRAVITY_ACCELERATION_MS2 = 9.81; // Earth gravitational acceleration (m/s^2)
export const POWERTRAIN_CLIMB_EFFICIENCY = 0.88; // 88% mechanical-to-electrical efficiency on uphill gradient
export const REGENERATIVE_BRAKE_BASE_EFFICIENCY = 0.65; // 65% kinetic energy recuperation into battery
export const BASE_ELECTRONICS_POWER_KW = 0.35; // Baseline electronics (infotainment, sensors, BMS, pumps)
export const DEFAULT_SAFETY_SOC_MARGIN_PERCENT = 15.0; // Reserve buffer threshold
export const REGEN_THROTTLE_START_SOC_PERCENT = 85; // Above this SOC regeneration is throttled (calculateRegenThrottling)

export class RangePredictor {
  /**
   * Aerodynamic kinetic drag factor:
   * Energy consumption scales non-linearly above 60 km/h due to air resistance (v^2 to v^2.2)
   */
  public static calculateSpeedDragFactor(speedKmh: number): number {
    if (speedKmh <= 60) {
      return 1.0;
    }
    return 1.0 + 0.00008 * Math.pow(speedKmh - 60, 2.2);
  }

  /**
   * Temperature Efficiency Multiplier (Electrochemical internal resistance):
   * Below 20°C: Lithium-ion viscosity increases; battery internal resistance rises (+1.2% per °C drop)
   * Between 20°C and 30°C: Optimal electrochemical window (1.0x baseline)
   * Above 30°C: Active battery pack cooling energy draws power (+0.6% per °C rise)
   */
  public static calculateTemperatureMultiplier(ambientTempC: number): number {
    if (ambientTempC < 20) {
      return 1.0 + 0.012 * (20 - ambientTempC);
    }
    if (ambientTempC > 30) {
      return 1.0 + 0.006 * (ambientTempC - 30);
    }
    return 1.0;
  }

  /**
   * Regenerative Braking Throttling Factor:
   * When SOC > 85%, battery cannot absorb full regenerative high-current without cell overvoltage
   * Throttles linearly down to 0% regeneration at 100% SOC.
   */
  public static calculateRegenThrottling(currentSocPercent: number): number {
    if (currentSocPercent <= REGEN_THROTTLE_START_SOC_PERCENT) {
      return 1.0;
    }
    if (currentSocPercent >= 100) {
      return 0.0;
    }
    return (100 - currentSocPercent) / 15.0;
  }

  /**
   * HVAC auxiliary load calculation:
   * Power (kW) demanded by compressor/heat-pump to maintain cabin setpoint.
   */
  public static calculateHvacPowerKw(
    hvacActive: boolean,
    ambientTempC: number,
    targetCabinTempC: number | undefined
  ): number {
    if (!hvacActive) {
      return BASE_ELECTRONICS_POWER_KW;
    }
    // Active HVAC has no default setpoint (validated before any calculation).
    if (targetCabinTempC === undefined) throw new Error('active HVAC requires a target cabin temperature');
    const tempDelta = Math.abs(ambientTempC - targetCabinTempC);
    const climateDemandKw = 0.08 * tempDelta;
    return BASE_ELECTRONICS_POWER_KW + Math.min(climateDemandKw, 3.5); // Capped at 3.5 kW max HVAC draw
  }

  /**
   * Gravitational potential energy adjustment (kWh):
   * Delta E = (m * g * delta_h) / (3.6 * 10^6)
   */
  public static calculateElevationEnergyKwh(
    elevationChangeMeters: number,
    grossMassKg: number,
    currentSocPercent: number
  ): { netElevationKwh: number; regenRecoveredKwh: number } {
    const rawEnergyKwh = (grossMassKg * GRAVITY_ACCELERATION_MS2 * Math.abs(elevationChangeMeters)) / 3600000;

    if (elevationChangeMeters > 0) {
      // Uphill climb
      const climbKwh = rawEnergyKwh / POWERTRAIN_CLIMB_EFFICIENCY;
      return { netElevationKwh: climbKwh, regenRecoveredKwh: 0 };
    } else if (elevationChangeMeters < 0) {
      // Downhill descent (regenerative braking)
      const regenFactor = this.calculateRegenThrottling(currentSocPercent);
      const regenKwh = rawEnergyKwh * REGENERATIVE_BRAKE_BASE_EFFICIENCY * regenFactor;
      return { netElevationKwh: -regenKwh, regenRecoveredKwh: regenKwh };
    }

    return { netElevationKwh: 0, regenRecoveredKwh: 0 };
  }

  /**
   * Core deterministic route simulation engine
   */
  public static simulateRoute(params: RangePredictorParams): {
    totalDistanceKm: number;
    totalDurationMinutes: number;
    netEnergyConsumedKwh: number;
    departureSocPercent: number;
    projectedArrivalSocPercent: number;
    /**
     * The model's estimate that the arrival SOC falls below the reserve. Terrain-blind when
     * `energyAssessment.terrain` is NOT_MODELLED, so it is an input for finding stations, not a
     * decision; the decision is `energyAssessment.chargingRequirement`.
     */
    belowReserveEstimate: boolean;
    energyAssessment: EnergyAssessment;
    waypoints: RouteWaypoint[];
    /**
     * Net energy of each step in kWh, aligned with `waypoints` (step i ends at waypoint i). Unrounded
     * and unclamped, unlike the waypoint SOC, so a charging planner can account for consumption after
     * a recharge without reading it back from a profile that stops at 0%.
     */
    stepNetEnergyKwh: number[];
    /**
     * Regeneration credited in each step in kWh (>= 0), aligned with `waypoints`. Already subtracted in
     * `stepNetEnergyKwh` (a descent contributes `-regenRecoveredKwh`), so net + regeneration is the step
     * energy without any regeneration credit. 0 without terrain or on non-descending steps.
     */
    stepRegenerationKwh: number[];
    /** null = elevation unavailable: terrain energy (climb and regeneration) is not modelled. */
    elevationSummary: {
      totalGainMeters: number;
      totalLossMeters: number;
      maxElevationMeters: number;
      minElevationMeters: number;
    } | null;
    breakdown: {
      aerodynamicEnergyKwh: number;
      rollingResistanceEnergyKwh: number;
      elevationNetEnergyKwh: number | null;
      regenerativeRecoveryKwh: number | null;
      hvacAuxiliaryEnergyKwh: number;
    };
  } {
    // Invalid inputs never reach the calculation (no clamping into a valid-looking result).
    const issues = validateEnergyInputs(params);
    if (issues.length > 0) throw new InvalidEnergyInputError(issues);

    // Elevation is all-or-nothing: if any step lacks it, terrain is not modelled for the route,
    // rather than mixing measured and missing grades.
    const elevationAvailable = params.steps.every(
      (s) => s.startElevationMeters !== null && s.endElevationMeters !== null
    );
    const grossMassKg = VEHICLE_BASE_MASS_KG + params.payloadKg;
    const tempMultiplier = this.calculateTemperatureMultiplier(params.ambientTemperatureC);
    const hvacPowerKw = this.calculateHvacPowerKw(
      params.hvacActive,
      params.ambientTemperatureC,
      params.targetCabinTempC
    );
    const safetyMargin = params.safetyMarginPercent ?? DEFAULT_SAFETY_SOC_MARGIN_PERCENT;

    let currentSoc = params.currentSocPercent;
    let belowReserveAtStepEnd = false;
    let accumulatedDistanceKm = 0;
    let accumulatedDurationMinutes = 0;
    let totalNetEnergyKwh = 0;

    let totalGainMeters = 0;
    let totalLossMeters = 0;
    let maxElevation = -Infinity;
    let minElevation = Infinity;

    let totalAeroKwh = 0;
    let totalRollingKwh = 0;
    let totalElevationNetKwh = 0;
    let totalRegenKwh = 0;
    let totalHvacKwh = 0;

    const waypoints: RouteWaypoint[] = [];
    const stepNetEnergies: number[] = [];
    const stepRegenerations: number[] = [];

    for (let i = 0; i < params.steps.length; i++) {
      const step = params.steps[i];
      let deltaElevation = 0;
      if (elevationAvailable && step.startElevationMeters !== null && step.endElevationMeters !== null) {
        deltaElevation = step.endElevationMeters - step.startElevationMeters;
        if (deltaElevation > 0) totalGainMeters += deltaElevation;
        if (deltaElevation < 0) totalLossMeters += Math.abs(deltaElevation);
        maxElevation = Math.max(maxElevation, step.startElevationMeters, step.endElevationMeters);
        minElevation = Math.min(minElevation, step.startElevationMeters, step.endElevationMeters);
      }

      // 1. Kinetic & Rolling resistance baseline
      const speedFactor = this.calculateSpeedDragFactor(step.averageSpeedKmh);
      const stepRollingKwh = step.distanceKm * params.baseConsumptionKwhKm * tempMultiplier;
      const stepAeroKwh = step.distanceKm * params.baseConsumptionKwhKm * (speedFactor - 1.0) * tempMultiplier;

      // 2. Elevation energy
      const { netElevationKwh, regenRecoveredKwh } = this.calculateElevationEnergyKwh(
        deltaElevation,
        grossMassKg,
        currentSoc
      );

      // 3. HVAC auxiliary energy
      const stepHvacKwh = (hvacPowerKw * step.durationMinutes) / 60.0;

      // Net step energy
      const stepNetEnergyKwh = stepRollingKwh + stepAeroKwh + netElevationKwh + stepHvacKwh;

      totalRollingKwh += stepRollingKwh;
      totalAeroKwh += stepAeroKwh;
      totalElevationNetKwh += netElevationKwh;
      totalRegenKwh += regenRecoveredKwh;
      totalHvacKwh += stepHvacKwh;
      totalNetEnergyKwh += stepNetEnergyKwh;
      stepNetEnergies.push(stepNetEnergyKwh);
      stepRegenerations.push(regenRecoveredKwh);

      // Deduct from battery SOC
      const socConsumedPercent = (stepNetEnergyKwh / params.usableBatteryCapacityKwh) * 100.0;
      currentSoc = Math.max(0, Math.min(100, currentSoc - socConsumedPercent));
      if (currentSoc < safetyMargin) belowReserveAtStepEnd = true;

      accumulatedDistanceKm += step.distanceKm;
      accumulatedDurationMinutes += step.durationMinutes;

      waypoints.push({
        latitude: step.endCoordinate[1],
        longitude: step.endCoordinate[0],
        elevationMeters: elevationAvailable ? step.endElevationMeters : null,
        distanceFromStartKm: Math.round(accumulatedDistanceKm * 100) / 100,
        estimatedSocPercent: Math.round(currentSoc * 10) / 10,
        speedKmh: step.averageSpeedKmh,
      });
    }

    const projectedArrivalSocPercent = Math.round(currentSoc * 10) / 10;
    // The departure SOC counts too: starting below the reserve is below it, whatever SOC a later
    // regenerative descent is estimated to recover. Decided on the unrounded SOC (DEC-051), as the
    // charging planner decides a reserve breach, so the two always agree: a step-end SOC of 14.96%
    // is below a 15% reserve even though the rounded waypoint shows 15.0%.
    const belowReserveEstimate = params.currentSocPercent < safetyMargin || belowReserveAtStepEnd;
    // Without terrain, an estimate above the reserve does not show that no charging is needed (a climb
    // could consume the margin), and one below it does not show that charging is: the requirement is
    // UNKNOWN either way.
    const terrainModelled = elevationAvailable && params.steps.length > 0;
    const energyAssessment: EnergyAssessment = terrainModelled
      ? { terrain: 'MODELLED', chargingRequirement: belowReserveEstimate ? 'REQUIRED' : 'NOT_REQUIRED' }
      : { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };

    return {
      totalDistanceKm: Math.round(accumulatedDistanceKm * 100) / 100,
      totalDurationMinutes: Math.round(accumulatedDurationMinutes),
      netEnergyConsumedKwh: Math.round(totalNetEnergyKwh * 100) / 100,
      departureSocPercent: params.currentSocPercent,
      projectedArrivalSocPercent,
      belowReserveEstimate,
      energyAssessment,
      waypoints,
      stepNetEnergyKwh: stepNetEnergies,
      stepRegenerationKwh: stepRegenerations,
      elevationSummary:
        elevationAvailable && maxElevation !== -Infinity
          ? {
              totalGainMeters: Math.round(totalGainMeters),
              totalLossMeters: Math.round(totalLossMeters),
              maxElevationMeters: Math.round(maxElevation),
              minElevationMeters: Math.round(minElevation),
            }
          : null,
      breakdown: {
        aerodynamicEnergyKwh: Math.round(totalAeroKwh * 100) / 100,
        rollingResistanceEnergyKwh: Math.round(totalRollingKwh * 100) / 100,
        elevationNetEnergyKwh: elevationAvailable ? Math.round(totalElevationNetKwh * 100) / 100 : null,
        regenerativeRecoveryKwh: elevationAvailable ? Math.round(totalRegenKwh * 100) / 100 : null,
        hvacAuxiliaryEnergyKwh: Math.round(totalHvacKwh * 100) / 100,
      },
    };
  }
}
