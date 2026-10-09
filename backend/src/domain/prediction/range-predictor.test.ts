import { describe, it, expect } from 'vitest';
import { RangePredictor, RouteStepInput } from './range-predictor.js';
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

describe('SohEstimator Unit Tests', () => {
  it('estimates baseline for new vehicle', () => {
    const result = SohEstimator.estimate({
      vehicleId: 'test-v1',
      nominalCapacityKwh: 60,
      logs: [],
    });

    expect(result.currentSohPercent).toBe(100.0);
    expect(result.totalFastChargeSessions).toBe(0);
    expect(result.actionableTips.length).toBeGreaterThan(0);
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

    expect(result.currentSohPercent).toBeLessThan(100);
    expect(result.degradationBreakdown.fastChargeStressLossPercent).toBeGreaterThan(0);
    expect(result.degradationBreakdown.thermalStressLossPercent).toBeGreaterThan(0);
    expect(result.fastChargeRatioPercent).toBe(50);
  });
});
