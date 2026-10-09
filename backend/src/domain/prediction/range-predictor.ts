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
  targetCabinTempC: number;
  payloadKg: number;
  steps: RouteStepInput[];
  safetyMarginPercent?: number;
}

// Physical and Heuristic Mathematical Constants (Transparent & Documented)
export const VEHICLE_BASE_MASS_KG = 1650; // Standard medium C-segment EV base curb weight
export const GRAVITY_ACCELERATION_MS2 = 9.81; // Earth gravitational acceleration (m/s^2)
export const POWERTRAIN_CLIMB_EFFICIENCY = 0.88; // 88% mechanical-to-electrical efficiency on uphill gradient
export const REGENERATIVE_BRAKE_BASE_EFFICIENCY = 0.65; // 65% kinetic energy recuperation into battery
export const BASE_ELECTRONICS_POWER_KW = 0.35; // Baseline electronics (infotainment, sensors, BMS, pumps)
export const DEFAULT_SAFETY_SOC_MARGIN_PERCENT = 15.0; // Reserve buffer threshold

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
    if (currentSocPercent <= 85) {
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
  public static calculateHvacPowerKw(hvacActive: boolean, ambientTempC: number, targetCabinTempC: number): number {
    if (!hvacActive) {
      return BASE_ELECTRONICS_POWER_KW;
    }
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

      // Deduct from battery SOC
      const socConsumedPercent = (stepNetEnergyKwh / params.usableBatteryCapacityKwh) * 100.0;
      currentSoc = Math.max(0, Math.min(100, currentSoc - socConsumedPercent));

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
    const belowReserveEstimate =
      projectedArrivalSocPercent < safetyMargin || waypoints.some((wp) => wp.estimatedSocPercent < safetyMargin);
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
