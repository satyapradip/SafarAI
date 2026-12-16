import { describe, expect, it } from 'vitest';
import type { ChargingStop, RoutePlanResponse } from '@safarai/types';
import { deriveTripViability } from './trip-viability';
import type { TripFacts } from './trip-results';

describe('deriveTripViability', () => {
  const baseFacts: TripFacts = {
    distanceKm: 240,
    durationMinutes: 210,
    arrival: { kind: 'ESTIMATE', percent: 35 },
    energyKwh: 45,
    chargingRequirement: 'NOT_REQUIRED',
  };

  const basePlan = {
    totalDistanceKm: 240,
    totalDurationMinutes: 210,
    projectedArrivalSocPercent: 35,
    netEnergyConsumedKwh: 45,
    energyAssessment: {
      terrain: 'MODELLED' as const,
      chargingRequirement: 'NOT_REQUIRED' as const,
    },
    chargingStops: [],
  } as unknown as RoutePlanResponse;

  const mockRejected = {
    incompatibleConnector: 2,
    unreachableWithReserve: 0,
    missingPowerData: 0,
    missingConnectorData: 0,
  };

  it('scenario 1: projected arrival charge < 0 (RUNS_OUT) yields INSUFFICIENT_RANGE', () => {
    const facts: TripFacts = {
      ...baseFacts,
      arrival: { kind: 'RUNS_OUT' },
      chargingRequirement: 'REQUIRED',
    };
    const plan = {
      ...basePlan,
      projectedArrivalSocPercent: 0,
    } as unknown as RoutePlanResponse;

    const result = deriveTripViability({
      isEv: true,
      facts,
      chargingUiState: {
        kind: 'NO_COMPATIBLE_STATION',
        requiredWithoutStop: true,
        stale: false,
        rejected: mockRejected,
        message: 'No compatible stations',
      },
      plan,
    });

    expect(result.kind).toBe('INSUFFICIENT_RANGE');
    expect(result.level).toBe('critical');
    expect(result.isDirectStartAllowed).toBe(false);
    expect(result.actionLabel).toBe('Review range warning');
    expect(result.acknowledgeButtonLabel).toContain('Acknowledge range warning');
    expect(result.subReason?.code).toBe('BATTERY_DEPLETION');
    expect(result.recommendedActions.length).toBeGreaterThan(0);
  });

  it('scenario 2: charging required with zero stops yields CHARGING_UNRESOLVED', () => {
    const facts: TripFacts = {
      ...baseFacts,
      arrival: { kind: 'ESTIMATE', percent: 8 },
      chargingRequirement: 'REQUIRED',
    };

    const result = deriveTripViability({
      isEv: true,
      facts,
      chargingUiState: {
        kind: 'NO_COMPATIBLE_STATION',
        requiredWithoutStop: true,
        stale: false,
        rejected: mockRejected,
        message: 'No compatible stations found',
      },
      plan: basePlan,
    });

    expect(result.kind).toBe('CHARGING_UNRESOLVED');
    expect(result.level).toBe('warning');
    expect(result.isDirectStartAllowed).toBe(false);
    expect(result.actionLabel).toBe('Review charging notice');
    expect(result.acknowledgeButtonLabel).toContain('Acknowledge charging notice');
    expect(result.subReason?.code).toBe('NO_COMPATIBLE_STATION');
  });

  it('shows a reserve warning without turning an estimate into a confirmed charging plan', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: { ...baseFacts, chargingRequirement: 'UNKNOWN' },
      plan: {
        ...basePlan,
        belowReserveEstimate: true,
        energyAssessment: { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' },
      },
      chargingUiState: null,
    });
    expect(result.title).toContain('Plan for charging');
    expect(result.isDirectStartAllowed).toBe(false);
  });

  it('scenario 3: charging status UNKNOWN yields UNKNOWN_ENERGY', () => {
    const facts: TripFacts = {
      ...baseFacts,
      chargingRequirement: 'UNKNOWN',
    };
    const plan = {
      ...basePlan,
      energyAssessment: {
        terrain: 'NOT_MODELLED' as const,
        chargingRequirement: 'UNKNOWN' as const,
      },
    } as unknown as RoutePlanResponse;

    const result = deriveTripViability({
      isEv: true,
      facts,
      chargingUiState: null,
      plan,
    });

    expect(result.kind).toBe('UNKNOWN_ENERGY');
    expect(result.level).toBe('warning');
    expect(result.isDirectStartAllowed).toBe(false);
    expect(result.actionLabel).toBe('Review energy warning');
    expect(result.acknowledgeButtonLabel).toContain('Acknowledge energy warning');
    expect(result.subReason?.code).toBe('TERRAIN_UNMODELLED');
  });

  it('scenario 4: compatibility UNKNOWN yields CHARGING_UNRESOLVED', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: {
        ...baseFacts,
        chargingRequirement: 'REQUIRED',
      },
      chargingUiState: {
        kind: 'COMPATIBILITY_UNKNOWN',
        requiredWithoutStop: true,
        stale: false,
        candidates: [],
        rejected: mockRejected,
        promptForConnectors: true,
        message: 'Connectors unknown',
      },
      plan: basePlan,
    });

    expect(result.kind).toBe('CHARGING_UNRESOLVED');
    expect(result.level).toBe('warning');
    expect(result.isDirectStartAllowed).toBe(false);
    expect(result.subReason?.code).toBe('COMPATIBILITY_UNKNOWN');
  });

  it('scenario 5: verified compatible station present yields VIABLE', () => {
    const mockStops = [{ stationId: 's1', stationName: 'ChargePoint', arrivalSocPercent: 18, departureSocPercent: 80 }] as unknown as ChargingStop[];
    const result = deriveTripViability({
      isEv: true,
      facts: {
        ...baseFacts,
        arrival: { kind: 'ESTIMATE', percent: 45 },
        chargingRequirement: 'REQUIRED',
      },
      chargingUiState: {
        kind: 'STOPS_PLANNED',
        requiredWithoutStop: false,
        stale: false,
        stops: mockStops,
        finalArrivalSocPercent: { value: 45, lower: null, upper: null },
      },
      plan: {
        ...basePlan,
        chargingStops: mockStops as unknown as RoutePlanResponse['chargingStops'],
      },
    });

    expect(result.kind).toBe('VIABLE');
    expect(result.level).toBe('none');
    expect(result.isDirectStartAllowed).toBe(true);
    expect(result.actionLabel).toBe('Start live trip');
  });

  it('scenario 6: trip not requiring charging yields VIABLE', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: baseFacts,
      chargingUiState: {
        kind: 'NOT_REQUIRED',
        requiredWithoutStop: false,
        stale: false,
      },
      plan: basePlan,
    });

    expect(result.kind).toBe('VIABLE');
    expect(result.level).toBe('none');
    expect(result.isDirectStartAllowed).toBe(true);
    expect(result.actionLabel).toBe('Start live trip');
  });

  it('scenario 7: unknown energy result (terrain unmodelled) yields UNKNOWN_ENERGY', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: {
        ...baseFacts,
        chargingRequirement: 'UNKNOWN',
      },
      chargingUiState: null,
      plan: {
        ...basePlan,
        energyAssessment: {
          terrain: 'NOT_MODELLED' as const,
          chargingRequirement: 'UNKNOWN' as const,
        },
      },
    });

    expect(result.kind).toBe('UNKNOWN_ENERGY');
    expect(result.level).toBe('warning');
    expect(result.isDirectStartAllowed).toBe(false);
  });

  it('handles non-EV trips as VIABLE unconditionally', () => {
    const result = deriveTripViability({
      isEv: false,
      facts: {
        distanceKm: 180,
        durationMinutes: 150,
        arrival: null,
        energyKwh: null,
        chargingRequirement: null,
      },
      chargingUiState: null,
      plan: null,
    });

    expect(result.kind).toBe('VIABLE');
    expect(result.level).toBe('none');
    expect(result.isDirectStartAllowed).toBe(true);
    expect(result.actionLabel).toBe('Start live trip');
  });

  it('handles live charger data unavailable as CHARGING_UNRESOLVED', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: {
        ...baseFacts,
        chargingRequirement: 'REQUIRED',
      },
      chargingUiState: {
        kind: 'CHARGER_DATA_UNAVAILABLE',
        requiredWithoutStop: true,
        stale: false,
        code: 'CHARGER_DATA_UNAVAILABLE',
        retryable: true,
        message: 'Live charger data unavailable',
      },
      plan: basePlan,
    });

    expect(result.kind).toBe('CHARGING_UNRESOLVED');
    expect(result.level).toBe('warning');
    expect(result.subReason?.code).toBe('CHARGER_DATA_UNAVAILABLE');
  });

  it('handles unconfirmed vehicle inputs as CHARGING_UNRESOLVED', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: {
        ...baseFacts,
        chargingRequirement: 'REQUIRED',
      },
      chargingUiState: {
        kind: 'VEHICLE_INPUTS_UNCONFIRMED',
        requiredWithoutStop: true,
        stale: false,
        message: 'Inputs unconfirmed',
      },
      plan: basePlan,
    });

    expect(result.kind).toBe('CHARGING_UNRESOLVED');
    expect(result.subReason?.code).toBe('VEHICLE_INPUTS_UNCONFIRMED');
  });

  it('handles missing facts as UNKNOWN_ENERGY', () => {
    const result = deriveTripViability({
      isEv: true,
      facts: null,
      chargingUiState: null,
      plan: null,
    });

    expect(result.kind).toBe('UNKNOWN_ENERGY');
    expect(result.isDirectStartAllowed).toBe(false);
  });
});
