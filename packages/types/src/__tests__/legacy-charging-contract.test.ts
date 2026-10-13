import { describe, it, expect } from 'vitest';
import {
  ItineraryItemSchema,
  chargingConsistencyIssues,
  chargingPlanSchema,
  chargingRejectionSummarySchema,
  legacyChargingStopsFromSection,
  routePlanRequestSchema,
  type ChargingSection,
  type ChargingStopRecommendation,
  type EnergyAssessment,
} from '../index.js';
import { NOW, baselinePolicy, chargingCandidate, chargingStop, knownCompat, rejected, stopsPlanned, unknownCompat, uuid } from './plan-fixtures.js';

/**
 * DEC-051: the canonical charging section on the legacy route plan and itinerary responses, the
 * legacy `chargingStops` view derived from it, and the cross-checks against the resolved policy.
 */

const REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' };
const NOT_REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' };
const UNDECIDED: EnergyAssessment = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };

const ready = (data: unknown): ChargingSection => ({ status: 'READY', data: chargingPlanSchema.parse(data), completedAt: NOW });
const stopsSection = (overrides: Record<string, unknown> = {}) => ready({ ...stopsPlanned(), ...overrides });
const issuesFor = (charging: ChargingSection, energyAssessment: EnergyAssessment = REQUIRED, chargingStops?: ChargingStopRecommendation[]) =>
  chargingConsistencyIssues({ planningPolicy: baselinePolicy(), energyAssessment, charging, chargingStops });

describe('charging rejection summary', () => {
  it('requires missingConnectorData and rejects unknown keys', () => {
    expect(chargingRejectionSummarySchema.safeParse(rejected()).success).toBe(true);
    const withoutConnectorData: Partial<ReturnType<typeof rejected>> = rejected();
    delete withoutConnectorData.missingConnectorData;
    expect(chargingRejectionSummarySchema.safeParse(withoutConnectorData).success).toBe(false);
    expect(chargingRejectionSummarySchema.safeParse({ ...rejected(), missingTariffData: 0 }).success).toBe(false);
  });

  it('never counts a station as incompatible while vehicle compatibility is unknown', () => {
    const plan = { outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: unknownCompat(), candidates: [], rejected: rejected() };
    expect(chargingPlanSchema.safeParse(plan).success).toBe(true);
    expect(chargingPlanSchema.safeParse({ ...plan, rejected: { ...rejected(), incompatibleConnector: 1 } }).success).toBe(false);
    // Unreachable stations are a valid reason for an empty candidate list.
    expect(chargingPlanSchema.safeParse({ ...plan, rejected: { ...rejected(), unreachableWithReserve: 2 } }).success).toBe(true);
  });
});

describe('legacyChargingStopsFromSection', () => {
  it('derives one legacy stop per canonical stop, keeping unknown tariff and cost null', () => {
    expect(legacyChargingStopsFromSection(stopsSection())).toEqual([
      {
        stationId: uuid(101),
        stationName: 'Test Station 1',
        networkName: 'Test Network',
        latitude: 12.03,
        longitude: 77.05,
        detourDistanceKm: 0.3,
        arrivalSocPercent: 60,
        targetSocPercent: 70,
        estimatedChargeMinutes: 10,
        chargerPowerKw: 60,
        connectorType: 'CCS2',
        tariffPerKwh: null,
        estimatedCost: null,
      },
    ]);
  });

  it('carries a known tariff and cost only from the canonical record', () => {
    const stop = {
      ...chargingStop(1),
      tariff: { perKwh: 18, currency: 'INR' },
      estimatedCost: { amount: { value: 180, lower: null, upper: null }, currency: 'INR' },
    };
    const [legacy] = legacyChargingStopsFromSection(stopsSection({ stops: [stop] }));
    expect(legacy).toMatchObject({ tariffPerKwh: 18, estimatedCost: 180 });
  });

  it('is empty for every state and outcome other than STOPS_PLANNED', () => {
    const others: ChargingSection[] = [
      ready({ outcome: 'NOT_REQUIRED', vehicleCompatibility: unknownCompat() }),
      ready({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', vehicleCompatibility: knownCompat(), rejected: rejected() }),
      ready({ outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: unknownCompat(), candidates: [chargingCandidate(1)], rejected: rejected() }),
      { status: 'FAILED', error: { code: 'CHARGER_DATA_UNAVAILABLE', message: 'query failed', retryable: true } },
      { status: 'UNAVAILABLE', reason: { code: 'DEPENDENCY_UNAVAILABLE', message: null, dependsOn: 'ENERGY' } },
      { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } },
    ];
    for (const section of others) expect(legacyChargingStopsFromSection(section)).toEqual([]);
  });
});

describe('chargingConsistencyIssues', () => {
  it('accepts consistent results for every state', () => {
    expect(issuesFor(stopsSection(), REQUIRED, legacyChargingStopsFromSection(stopsSection()))).toEqual([]);
    expect(issuesFor(ready({ outcome: 'NOT_REQUIRED', vehicleCompatibility: unknownCompat() }), NOT_REQUIRED, [])).toEqual([]);
    expect(
      issuesFor({ status: 'FAILED', error: { code: 'CHARGER_DATA_UNAVAILABLE', message: 'query failed', retryable: true } }, REQUIRED, []),
    ).toEqual([]);
    expect(
      issuesFor({ status: 'UNAVAILABLE', reason: { code: 'DEPENDENCY_UNAVAILABLE', message: 'no terrain', dependsOn: 'ENERGY' } }, UNDECIDED, []),
    ).toEqual([]);
    expect(
      chargingConsistencyIssues({
        planningPolicy: null,
        energyAssessment: null,
        charging: { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } },
      }),
    ).toEqual([]);
  });

  it('never accepts NOT_REQUIRED unless the energy assessment is NOT_REQUIRED', () => {
    const notRequired = ready({ outcome: 'NOT_REQUIRED', vehicleCompatibility: unknownCompat() });
    expect(issuesFor(notRequired, REQUIRED)).toContain('charging can be NOT_REQUIRED only when the energy assessment is NOT_REQUIRED');
    expect(issuesFor(notRequired, UNDECIDED)).toContain('charging can be NOT_REQUIRED only when the energy assessment is NOT_REQUIRED');
  });

  it('checks margins, departure SOC and the final arrival against the policy values', () => {
    const wrongMargin = { ...chargingStop(1), reachability: { reachableWithReserve: true, arrivalMarginPercent: 40 } };
    expect(issuesFor(stopsSection({ stops: [wrongMargin] })).some((i) => i.includes('arrival margin'))).toBe(true);

    expect(issuesFor(stopsSection({ stops: [{ ...chargingStop(1), departureSocPercent: 80 }] }))).toContain(
      'stop 0 must depart at the policy charging target SOC',
    );

    expect(issuesFor(stopsSection({ finalArrivalSocPercent: { value: 14.9999, lower: null, upper: null } }))).toContain(
      'the final arrival SOC is below the policy minimum arrival SOC',
    );
  });

  it('cannot be satisfied through rounding: an arrival of 14.9999% is below a 15% reserve', () => {
    const justBelow = {
      ...chargingStop(1),
      arrivalSocPercent: { value: 14.9999, lower: null, upper: null },
      reachability: { reachableWithReserve: true, arrivalMarginPercent: 0 },
    };
    const issues = issuesFor(stopsSection({ stops: [justBelow] }));
    expect(issues).toContain('station 0 arrives below the policy minimum arrival SOC');
    expect(issues.some((i) => i.includes('arrival margin'))).toBe(true);

    // A negative margin is not even a valid section.
    const negative = { ...justBelow, reachability: { reachableWithReserve: true, arrivalMarginPercent: -0.0001 } };
    const invalid = chargingConsistencyIssues({
      planningPolicy: baselinePolicy(),
      energyAssessment: REQUIRED,
      charging: { status: 'READY', completedAt: NOW, data: { ...stopsPlanned(), stops: [negative] } } as unknown as ChargingSection,
    });
    expect(invalid[0]).toMatch(/charging section is invalid/);
  });

  it('checks candidates against the policy minimum too', () => {
    const below = {
      ...chargingCandidate(1),
      arrivalSocPercent: { value: 10, lower: null, upper: null },
      reachability: { reachableWithReserve: true, arrivalMarginPercent: 0 },
    };
    const section = ready({ outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: unknownCompat(), candidates: [below], rejected: rejected() });
    expect(issuesFor(section)).toContain('station 0 arrives below the policy minimum arrival SOC');
  });

  it('requires the legacy view to equal the view derived from the section', () => {
    const derived = legacyChargingStopsFromSection(stopsSection());
    expect(issuesFor(stopsSection(), REQUIRED, [{ ...derived[0], estimatedCost: 0 }])).toContain(
      'chargingStops must equal the stops derived from the charging section',
    );
    // Non-empty legacy stops outside STOPS_PLANNED.
    const failed: ChargingSection = { status: 'FAILED', error: { code: 'CHARGER_DATA_UNAVAILABLE', message: 'query failed', retryable: true } };
    expect(issuesFor(failed, REQUIRED, derived)).toContain('chargingStops must equal the stops derived from the charging section');
  });

  it('rejects issue codes that do not belong to the charging section and a non-EV mismatch', () => {
    const wrongCode = { status: 'FAILED', error: { code: 'NO_ROUTE_FOUND', message: 'x', retryable: false } } as ChargingSection;
    expect(issuesFor(wrongCode)).toContain('NO_ROUTE_FOUND is not a charging issue code');
    expect(
      chargingConsistencyIssues({ planningPolicy: baselinePolicy(), energyAssessment: null, charging: stopsSection() }).length,
    ).toBeGreaterThan(0);
    expect(issuesFor({ status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } })).toContain(
      'charging is NOT_APPLICABLE exactly when there is no EV energy assessment',
    );
  });
});

describe('legacy itinerary item cost', () => {
  const item = {
    id: 'item-1',
    timeSlot: '08:00 AM - 08:30 AM',
    type: 'CHARGING_STOP',
    title: 'Charge',
    description: 'Charge',
    locationName: 'Test Station 1',
    coordinates: { latitude: 12.03, longitude: 77.05 },
    durationMinutes: 30,
  };

  it('keeps an unknown (null) cost null', () => {
    expect(ItineraryItemSchema.parse({ ...item, estimatedCost: null }).estimatedCost).toBeNull();
  });

  it('parses an omitted cost as unknown (null), never as 0', () => {
    expect(ItineraryItemSchema.parse(item).estimatedCost).toBeNull();
  });

  it('keeps a known cost, including a known zero, and rejects a negative one', () => {
    expect(ItineraryItemSchema.parse({ ...item, estimatedCost: 0 }).estimatedCost).toBe(0);
    expect(ItineraryItemSchema.parse({ ...item, estimatedCost: 412 }).estimatedCost).toBe(412);
    expect(ItineraryItemSchema.safeParse({ ...item, estimatedCost: -1 }).success).toBe(false);
  });
});

describe('route plan request policy fields', () => {
  const body = {
    origin: { latitude: 19, longitude: 72.8 },
    destination: { latitude: 18.5, longitude: 73.8 },
    ambientTemperatureC: 28,
    hvacActive: false,
    payloadKg: 100,
  };

  it('keeps omitted policy values omitted, so the service can record them as SYSTEM_DEFAULT', () => {
    const parsed = routePlanRequestSchema.parse(body);
    expect(parsed.safetyMarginPercent).toBeUndefined();
    expect(parsed.targetArrivalSocPercent).toBeUndefined();
    expect(parsed.targetCabinTempC).toBeUndefined();
  });

  it('keeps sent values, including one equal to the default', () => {
    const parsed = routePlanRequestSchema.parse({ ...body, safetyMarginPercent: 15, targetArrivalSocPercent: 25, targetCabinTempC: 22 });
    expect(parsed).toMatchObject({ safetyMarginPercent: 15, targetArrivalSocPercent: 25, targetCabinTempC: 22 });
  });

  it('keeps the reserve range', () => {
    expect(routePlanRequestSchema.safeParse({ ...body, safetyMarginPercent: 4 }).success).toBe(false);
    expect(routePlanRequestSchema.safeParse({ ...body, safetyMarginPercent: 31 }).success).toBe(false);
  });
});
