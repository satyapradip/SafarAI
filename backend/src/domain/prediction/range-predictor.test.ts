import { describe, it, expect } from 'vitest';
import {
  InvalidEnergyInputError,
  RangePredictor,
  RouteStepInput,
  validateEnergyInputs,
  type RangePredictorParams,
} from './range-predictor.js';
import { SohEstimator } from './soh-estimator.js';

describe('RangePredictor Unit Tests', () => {
  it('calculates speed drag factor correctly', () => {
    // Under 60 km/h is baseline 1.0
    expect(RangePredictor.calculateSpeedDragFactor(40)).toBe(1.0);
    expect(RangePredictor.calculateSpeedDragFactor(60)).toBe(1.0);

    // High highway speed (120 km/h) creates significant drag
    const highwayDrag = RangePredictor.calculateSpeedDragFactor(120);
    expect(highwayDrag).toBeGreaterThan(1.5);
  });

  it('calculates temperature efficiency multiplier correctly', () => {
    // Optimal window 20-30 C
    expect(RangePredictor.calculateTemperatureMultiplier(22)).toBe(1.0);
    expect(RangePredictor.calculateTemperatureMultiplier(25)).toBe(1.0);

    // Freezing weather (0 C) increases consumption by 24%
    const freezingFactor = RangePredictor.calculateTemperatureMultiplier(0);
    expect(freezingFactor).toBeCloseTo(1.24, 2);

    // Hot weather (40 C) increases consumption for battery cooling
    const hotFactor = RangePredictor.calculateTemperatureMultiplier(40);
    expect(hotFactor).toBeCloseTo(1.06, 2);
  });

  it('throttles regenerative braking at high SOC', () => {
    // Full regen below 85%
    expect(RangePredictor.calculateRegenThrottling(70)).toBe(1.0);
    expect(RangePredictor.calculateRegenThrottling(85)).toBe(1.0);

    // Half regen at 92.5%
    expect(RangePredictor.calculateRegenThrottling(92.5)).toBeCloseTo(0.5, 2);

    // Zero regen at 100%
    expect(RangePredictor.calculateRegenThrottling(100)).toBe(0.0);
  });

  it('recovers kinetic energy on downhill and spends energy on uphill', () => {
    const grossMass = 1800; // 1800 kg

    // 500m uphill climb
    const uphill = RangePredictor.calculateElevationEnergyKwh(500, grossMass, 50);
    expect(uphill.netElevationKwh).toBeGreaterThan(0);
    expect(uphill.regenRecoveredKwh).toBe(0);

    // 500m downhill descent at 50% SOC (full regen)
    const downhill = RangePredictor.calculateElevationEnergyKwh(-500, grossMass, 50);
    expect(downhill.netElevationKwh).toBeLessThan(0);
    expect(downhill.regenRecoveredKwh).toBeGreaterThan(0);
  });

  it('simulates a full realistic route correctly', () => {
    const steps: RouteStepInput[] = [
      {
        distanceKm: 20,
        durationMinutes: 15,
        averageSpeedKmh: 80,
        startElevationMeters: 50,
        endElevationMeters: 350, // 300m climb
        startCoordinate: [72.8777, 19.076],
        endCoordinate: [73.0, 19.1],
      },
      {
        distanceKm: 30,
        durationMinutes: 20,
        averageSpeedKmh: 90,
        startElevationMeters: 350,
        endElevationMeters: 100, // 250m descent
        startCoordinate: [73.0, 19.1],
        endCoordinate: [73.3, 19.2],
      },
    ];

    const result = RangePredictor.simulateRoute({
      usableBatteryCapacityKwh: 50,
      currentSocPercent: 80,
      baseConsumptionKwhKm: 0.15,
      ambientTemperatureC: 25,
      hvacActive: true,
      targetCabinTempC: 22,
      payloadKg: 150,
      steps,
      safetyMarginPercent: 15,
    });

    expect(result.totalDistanceKm).toBe(50);
    expect(result.netEnergyConsumedKwh).toBeGreaterThan(0);
    expect(result.projectedArrivalSocPercent).toBeLessThan(80);
    expect(result.waypoints.length).toBe(2);
    expect(result.elevationSummary).toEqual({ totalGainMeters: 300, totalLossMeters: 250, maxElevationMeters: 350, minElevationMeters: 50 });
    // With terrain modelled the requirement is decided.
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' });
    expect(result.belowReserveEstimate).toBe(false);
  });

  it('does not model terrain, or report any, when elevation is unavailable', () => {
    const steps: RouteStepInput[] = [
      { distanceKm: 20, durationMinutes: 15, averageSpeedKmh: 80, startElevationMeters: null, endElevationMeters: null, startCoordinate: [72.8777, 19.076], endCoordinate: [73.0, 19.1] },
      { distanceKm: 30, durationMinutes: 20, averageSpeedKmh: 90, startElevationMeters: null, endElevationMeters: null, startCoordinate: [73.0, 19.1], endCoordinate: [73.3, 19.2] },
    ];
    const result = RangePredictor.simulateRoute({
      usableBatteryCapacityKwh: 50,
      currentSocPercent: 80,
      baseConsumptionKwhKm: 0.15,
      ambientTemperatureC: 25,
      hvacActive: true,
      targetCabinTempC: 22,
      payloadKg: 150,
      steps,
      safetyMarginPercent: 15,
    });
    expect(result.elevationSummary).toBeNull();
    expect(result.breakdown.elevationNetEnergyKwh).toBeNull();
    expect(result.breakdown.regenerativeRecoveryKwh).toBeNull();
    expect(result.waypoints.map((w) => w.elevationMeters)).toEqual([null, null]);
    expect(result.netEnergyConsumedKwh).toBeGreaterThan(0);
    // Comfortably above the reserve terrain-blind, yet NOT a confirmed "no charging needed".
    expect(result.belowReserveEstimate).toBe(false);
    expect(result.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
  });

  it('treats partially missing elevation as unavailable for the whole route', () => {
    const result = RangePredictor.simulateRoute({
      usableBatteryCapacityKwh: 50,
      currentSocPercent: 80,
      baseConsumptionKwhKm: 0.15,
      ambientTemperatureC: 25,
      hvacActive: false,
      targetCabinTempC: 22,
      payloadKg: 0,
      steps: [
        { distanceKm: 20, durationMinutes: 15, averageSpeedKmh: 80, startElevationMeters: 50, endElevationMeters: 350, startCoordinate: [72.8777, 19.076], endCoordinate: [73.0, 19.1] },
        { distanceKm: 30, durationMinutes: 20, averageSpeedKmh: 90, startElevationMeters: 350, endElevationMeters: null, startCoordinate: [73.0, 19.1], endCoordinate: [73.3, 19.2] },
      ],
    });
    expect(result.elevationSummary).toBeNull();
    expect(result.breakdown.elevationNetEnergyKwh).toBeNull();
    expect(result.energyAssessment.chargingRequirement).toBe('UNKNOWN');
  });

  it('decides REQUIRED with terrain, and stays UNKNOWN without it, when the estimate falls below the reserve', () => {
    const step = (elevation: number | null): RouteStepInput => ({
      distanceKm: 200,
      durationMinutes: 150,
      averageSpeedKmh: 80,
      startElevationMeters: elevation,
      endElevationMeters: elevation,
      startCoordinate: [72.8777, 19.076],
      endCoordinate: [74.5, 19.1],
    });
    const base = {
      usableBatteryCapacityKwh: 30,
      currentSocPercent: 60,
      baseConsumptionKwhKm: 0.15,
      ambientTemperatureC: 25,
      hvacActive: false,
      targetCabinTempC: 22,
      payloadKg: 0,
      safetyMarginPercent: 15,
    };
    const modelled = RangePredictor.simulateRoute({ ...base, steps: [step(100)] });
    expect(modelled.belowReserveEstimate).toBe(true);
    expect(modelled.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    const blind = RangePredictor.simulateRoute({ ...base, steps: [step(null)] });
    expect(blind.belowReserveEstimate).toBe(true);
    expect(blind.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
  });
});

describe('RangePredictor reserve decision', () => {
  // Steep ghat descent (~1300 m over 15 km) in a small EV (17.6 kWh usable), departing at 0% SOC.
  const ghatDescent: RouteStepInput = {
    distanceKm: 15,
    durationMinutes: 25,
    averageSpeedKmh: 36,
    startElevationMeters: 2200,
    endElevationMeters: 900,
    startCoordinate: [76.695, 11.4102],
    endCoordinate: [76.644, 11.568],
  };
  const descent: RangePredictorParams = {
    usableBatteryCapacityKwh: 17.6,
    currentSocPercent: 0,
    baseConsumptionKwhKm: 0.13,
    ambientTemperatureC: 25,
    hvacActive: false,
    targetCabinTempC: 22,
    payloadKg: 150,
    steps: [ghatDescent],
    safetyMarginPercent: 10,
  };

  it('a departure below the reserve is never NOT_REQUIRED, even when regeneration lifts the estimate above it', () => {
    const result = RangePredictor.simulateRoute(descent);
    // Precondition: the arrival and every per-step estimate are above the reserve (regeneration).
    expect(result.projectedArrivalSocPercent).toBeGreaterThan(10);
    expect(result.waypoints.every((wp) => wp.estimatedSocPercent > 10)).toBe(true);
    // The departure SOC itself is below it, so the decision cannot be "not required".
    expect(result.belowReserveEstimate).toBe(true);
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
  });

  it('a departure at or above the reserve is decided by the arrival and per-step estimates as before', () => {
    const result = RangePredictor.simulateRoute({ ...descent, currentSocPercent: 10 });
    expect(result.belowReserveEstimate).toBe(false);
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' });
  });

  it('without terrain a departure below the reserve stays UNKNOWN', () => {
    const result = RangePredictor.simulateRoute({
      ...descent,
      steps: [{ ...ghatDescent, startElevationMeters: null, endElevationMeters: null }],
    });
    expect(result.belowReserveEstimate).toBe(true);
    expect(result.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
  });

  it('exposes unclamped per-step energy aligned with the waypoints', () => {
    const flat: RouteStepInput = { ...ghatDescent, startElevationMeters: 900, endElevationMeters: 900 };
    // Two 15 km steps from 1% SOC: the waypoint SOC stops at 0%, the step energy does not.
    const result = RangePredictor.simulateRoute({ ...descent, currentSocPercent: 1, steps: [flat, flat] });

    expect(result.stepNetEnergyKwh).toHaveLength(result.waypoints.length);
    expect(result.waypoints.map((wp) => wp.estimatedSocPercent)).toEqual([0, 0]);
    expect(result.stepNetEnergyKwh.every((e) => e > 0)).toBe(true);
    const total = result.stepNetEnergyKwh.reduce((sum, e) => sum + e, 0);
    expect(total).toBeCloseTo(result.netEnergyConsumedKwh, 2);
    // Flat steps credit no regeneration.
    expect(result.stepRegenerationKwh).toEqual([0, 0]);
  });

  it('exposes per-step regeneration already credited in the net energy (positive net = consumed)', () => {
    const result = RangePredictor.simulateRoute(descent);

    expect(result.stepRegenerationKwh).toHaveLength(result.waypoints.length);
    const [regen] = result.stepRegenerationKwh;
    const [net] = result.stepNetEnergyKwh;
    expect(regen).toBeGreaterThan(0);
    expect(regen).toBeCloseTo(result.breakdown.regenerativeRecoveryKwh as number, 2);
    // The steep descent recovers more than it consumes: negative net, which already subtracts the credit.
    expect(net).toBeLessThan(0);
    // Without the credit the step consumes energy (driving + HVAC), never less than zero.
    expect(net + regen).toBeGreaterThan(0);
  });
});

describe('RangePredictor energy input guard', () => {
  const step: RouteStepInput = {
    distanceKm: 20,
    durationMinutes: 15,
    averageSpeedKmh: 80,
    startElevationMeters: 50,
    endElevationMeters: 350,
    startCoordinate: [72.8777, 19.076],
    endCoordinate: [73.0, 19.1],
  };
  const valid: RangePredictorParams = {
    usableBatteryCapacityKwh: 50,
    currentSocPercent: 80,
    baseConsumptionKwhKm: 0.15,
    ambientTemperatureC: 25,
    hvacActive: true,
    targetCabinTempC: 22,
    payloadKg: 150,
    steps: [step],
    safetyMarginPercent: 15,
  };

  /** Simulates and returns the rejected fields; fails the test if a result was produced. */
  const rejectedFields = (params: RangePredictorParams): string[] => {
    try {
      const result = RangePredictor.simulateRoute(params);
      throw new Error(`expected rejection, got ${result.energyAssessment.chargingRequirement}`);
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidEnergyInputError);
      return (err as InvalidEnergyInputError).issues.map((i) => i.field);
    }
  };
  const withStep = (overrides: Partial<RouteStepInput>): RangePredictorParams => ({
    ...valid,
    steps: [{ ...step, ...overrides }],
  });

  it.each([
    ['usableBatteryCapacityKwh', 0],
    ['usableBatteryCapacityKwh', -40],
    ['usableBatteryCapacityKwh', Number.NaN],
    ['usableBatteryCapacityKwh', Number.POSITIVE_INFINITY],
    ['currentSocPercent', -1],
    ['currentSocPercent', 101],
    ['currentSocPercent', 500],
    ['currentSocPercent', Number.NaN],
    ['baseConsumptionKwhKm', 0],
    ['baseConsumptionKwhKm', -0.15],
    ['baseConsumptionKwhKm', Number.POSITIVE_INFINITY],
    ['payloadKg', -1],
    ['payloadKg', Number.NaN],
    ['payloadKg', Number.POSITIVE_INFINITY],
    ['ambientTemperatureC', Number.NaN],
    ['ambientTemperatureC', Number.NEGATIVE_INFINITY],
    ['ambientTemperatureC', 61],
    ['targetCabinTempC', Number.NaN],
    ['targetCabinTempC', 40],
    ['safetyMarginPercent', -5],
    ['safetyMarginPercent', 101],
    ['safetyMarginPercent', Number.NaN],
  ] as const)('rejects %s = %d instead of producing an estimate', (field, value) => {
    expect(rejectedFields({ ...valid, [field]: value })).toEqual([field]);
  });

  it.each([
    ['distanceKm', -20],
    ['distanceKm', Number.NaN],
    ['durationMinutes', -15],
    ['durationMinutes', Number.POSITIVE_INFINITY],
    ['averageSpeedKmh', -80],
    ['averageSpeedKmh', Number.NaN],
    ['startElevationMeters', Number.NaN],
    ['endElevationMeters', Number.POSITIVE_INFINITY],
  ] as const)('rejects step %s = %d', (field, value) => {
    expect(rejectedFields(withStep({ [field]: value }))).toEqual([`steps.0.${field}`]);
  });

  it('rejects a step with distance but no duration, and out-of-range coordinates', () => {
    expect(rejectedFields(withStep({ durationMinutes: 0 }))).toEqual(['steps.0.durationMinutes']);
    expect(rejectedFields(withStep({ endCoordinate: [190, 19.1] }))).toEqual(['steps.0.endCoordinate.0']);
    expect(rejectedFields(withStep({ startCoordinate: [72.8, Number.NaN] }))).toEqual(['steps.0.startCoordinate.1']);
  });

  it('reports every invalid input at once', () => {
    expect(rejectedFields({ ...valid, usableBatteryCapacityKwh: -40, currentSocPercent: 500 })).toEqual([
      'usableBatteryCapacityKwh',
      'currentSocPercent',
    ]);
  });

  it('never turns the audit probes (capacity -40, SOC 500) into NOT_REQUIRED', () => {
    expect(() => RangePredictor.simulateRoute({ ...valid, usableBatteryCapacityKwh: -40 })).toThrow(InvalidEnergyInputError);
    expect(() => RangePredictor.simulateRoute({ ...valid, currentSocPercent: 500 })).toThrow(InvalidEnergyInputError);
  });

  it('accepts the legitimate boundary and zero values', () => {
    for (const currentSocPercent of [0, 100]) {
      const result = RangePredictor.simulateRoute({ ...valid, currentSocPercent });
      expect(result.departureSocPercent).toBe(currentSocPercent);
    }
    expect(RangePredictor.simulateRoute({ ...valid, payloadKg: 0 }).netEnergyConsumedKwh).toBeGreaterThan(0);
    // A zero-length, zero-speed step beside a drivable one; null elevation; inactive HVAC with an
    // unused cabin temperature.
    const stationary: RouteStepInput = { ...step, distanceKm: 0, durationMinutes: 0, averageSpeedKmh: 0 };
    expect(RangePredictor.simulateRoute({ ...valid, steps: [stationary, step] }).totalDistanceKm).toBe(20);
    expect(() => RangePredictor.simulateRoute(withStep({ startElevationMeters: null, endElevationMeters: null }))).not.toThrow();
    expect(() => RangePredictor.simulateRoute({ ...valid, hvacActive: false, targetCabinTempC: 40 })).not.toThrow();
  });

  it('rejects null and non-object step entries as input issues, not TypeErrors', () => {
    for (const malformed of [null, undefined, 42, 'step', [20, 15]]) {
      const params = { ...valid, steps: [step, malformed as unknown as RouteStepInput] };
      expect(() => RangePredictor.simulateRoute(params)).toThrow(InvalidEnergyInputError);
      expect(validateEnergyInputs(params)).toEqual([{ field: 'steps.1', message: 'must be a route step object' }]);
    }
  });

  it('rejects zero speed on a step that has distance', () => {
    expect(rejectedFields(withStep({ averageSpeedKmh: 0 }))).toEqual(['steps.0.averageSpeedKmh']);
  });

  it('never returns a zero-energy or NOT_REQUIRED result for a route with no driving distance', () => {
    const stationary: RouteStepInput = { ...step, distanceKm: 0, durationMinutes: 0, averageSpeedKmh: 0 };
    // Empty route, with and without terrain-capable inputs, and a route of zero-length steps only.
    expect(rejectedFields({ ...valid, steps: [] })).toEqual(['steps']);
    expect(rejectedFields({ ...valid, steps: [stationary, stationary] })).toEqual(['steps']);
    // An invalid step is reported as itself, not hidden behind the empty-route issue.
    expect(rejectedFields(withStep({ distanceKm: -20 }))).toEqual(['steps.0.distanceKm']);
  });

  it('validateEnergyInputs is pure: a valid input has no issues and is not modified', () => {
    const snapshot = JSON.stringify(valid);
    expect(validateEnergyInputs(valid)).toEqual([]);
    expect(JSON.stringify(valid)).toBe(snapshot);
  });
});

describe('SohEstimator Unit Tests', () => {
  // R0: this test previously asserted a 100% SOH "baseline" (plus assumed capacity, 250,000 km lifetime,
  // 25°C and tips) for a vehicle with no battery logs. With no recorded history, health is UNKNOWN.
  it('reports health as UNKNOWN, with no assumed values, when no battery history exists', () => {
    const result = SohEstimator.estimate({
      vehicleId: 'test-v1',
      nominalCapacityKwh: 60,
      logs: [],
    });

    expect(result).toEqual({
      healthStatus: 'UNKNOWN',
      reason: 'NO_BATTERY_HISTORY',
      vehicleId: 'test-v1',
      nominalCapacityKwh: 60,
      historicalLogs: [],
    });
    for (const assumed of ['currentSohPercent', 'currentUsableCapacityKwh', 'estimatedRemainingLifetimeKm', 'avgOperatingTempC', 'actionableTips']) {
      expect(result).not.toHaveProperty(assumed);
    }
  });

  it('calculates realistic degradation for vehicle with high fast-charge and heat cycles', () => {
    const result = SohEstimator.estimate({
      vehicleId: 'test-v2',
      nominalCapacityKwh: 60,
      logs: [
        {
          id: 'log-1',
          vehicleId: 'test-v2',
          sohPercent: 92.5,
          fastChargeCount: 150,
          totalChargeCycles: 300,
          avgTemperatureC: 38.0,
          highTempExposureHrs: 500,
          recordedAt: new Date().toISOString(),
        },
      ],
    });

    expect(result.healthStatus).toBe('ESTIMATED');
    if (result.healthStatus !== 'ESTIMATED') throw new Error('expected an estimate from a recorded log');
    expect(result.historicalLogs).toHaveLength(1);
    expect(result.currentSohPercent).toBeLessThan(100);
    expect(result.degradationBreakdown.fastChargeStressLossPercent).toBeGreaterThan(0);
    expect(result.degradationBreakdown.thermalStressLossPercent).toBeGreaterThan(0);
    expect(result.fastChargeRatioPercent).toBe(50);
  });
});
