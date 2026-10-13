import { describe, it, expect } from 'vitest';
import {
  ItineraryItemSchema,
  PlanItineraryRequestSchema,
  supportedConnectorsSchema,
  chargingCandidateSchema,
  chargingStopSchema,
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
    // With known vehicle connectors, verified incompatibility may be counted (DEC-052).
    expect(
      chargingPlanSchema.safeParse({ ...plan, vehicleCompatibility: knownCompat(), rejected: { ...rejected(), incompatibleConnector: 1 } }).success,
    ).toBe(true);
  });
});

describe('charging candidates are never confirmed stops (DEC-052)', () => {
  type Evidence = 'VERIFIED_MATCH' | 'UNVERIFIED' | 'NO_CONNECTOR_DATA' | 'VEHICLE_CONNECTORS_UNKNOWN';
  const candidate = (connectorEvidence: Evidence, reasons: string[], extra: Record<string, unknown> = {}) => ({
    ...chargingCandidate(1),
    connectorEvidence,
    stopEligibility: { confirmed: false, reasons },
    ...extra,
  });
  const valid = (c: unknown) => chargingCandidateSchema.safeParse(c).success;
  const plan = (candidates: unknown[], vehicleCompatibility: unknown = knownCompat()) =>
    chargingPlanSchema.safeParse({ outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility, candidates, rejected: rejected() }).success;

  it('accepts a verified connector match that is unconfirmed because access is unverified', () => {
    const c = candidate('VERIFIED_MATCH', ['ACCESS_ROUTE_UNVERIFIED']);
    expect(valid(c)).toBe(true);
    expect(plan([c])).toBe(true);
    // Its compatibility still says suitability as a stop is not established.
    expect(chargingCandidateSchema.parse(c).compatibility).toBe('UNKNOWN');
  });

  it('can never be marked confirmed, compatible, or left without a reason', () => {
    const base = candidate('VERIFIED_MATCH', ['ACCESS_ROUTE_UNVERIFIED']);
    expect(valid({ ...base, stopEligibility: { confirmed: true, reasons: ['ACCESS_ROUTE_UNVERIFIED'] } })).toBe(false);
    expect(valid({ ...base, stopEligibility: { confirmed: false, reasons: [] } })).toBe(false);
    expect(valid({ ...base, compatibility: 'COMPATIBLE' })).toBe(false);
    // No selected connector, charge time or cost on a candidate.
    expect(valid({ ...base, connectorType: 'CCS2' })).toBe(false);
    expect(valid({ ...base, estimatedChargeSeconds: { value: 600, lower: 500, upper: null } })).toBe(false);
  });

  it('ties connector evidence to the reasons', () => {
    // A verified match cannot also claim unverified connector data or unknown vehicle connectors.
    expect(valid(candidate('VERIFIED_MATCH', ['CONNECTOR_DATA_UNVERIFIED']))).toBe(false);
    expect(valid(candidate('VERIFIED_MATCH', ['VEHICLE_CONNECTORS_UNKNOWN', 'ACCESS_ROUTE_UNVERIFIED']))).toBe(false);
    // Unverified or missing connector data must say so.
    expect(valid(candidate('UNVERIFIED', ['ACCESS_ROUTE_UNVERIFIED']))).toBe(false);
    expect(valid(candidate('UNVERIFIED', ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED']))).toBe(true);
    expect(valid(candidate('NO_CONNECTOR_DATA', ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED']))).toBe(true);
    // Unknown vehicle connectors must say so, and only then.
    expect(valid(candidate('VEHICLE_CONNECTORS_UNKNOWN', ['ACCESS_ROUTE_UNVERIFIED']))).toBe(false);
    expect(valid(candidate('UNVERIFIED', ['VEHICLE_CONNECTORS_UNKNOWN', 'CONNECTOR_DATA_UNVERIFIED']))).toBe(false);
    // Duplicate or unknown reasons are rejected.
    expect(valid(candidate('UNVERIFIED', ['CONNECTOR_DATA_UNVERIFIED', 'CONNECTOR_DATA_UNVERIFIED']))).toBe(false);
    expect(valid(candidate('UNVERIFIED', ['CONNECTOR_DATA_UNVERIFIED', 'PROBABLY_FINE']))).toBe(false);
  });

  it('keeps estimated and ambiguous route positions explicit', () => {
    expect(valid(candidate('VERIFIED_MATCH', ['ROUTE_POSITION_ESTIMATED']))).toBe(true);
    expect(valid(candidate('VERIFIED_MATCH', ['ROUTE_POSITION_AMBIGUOUS', 'ACCESS_ROUTE_UNVERIFIED']))).toBe(true);
    expect(valid(candidate('VERIFIED_MATCH', ['PLAN_INCOMPLETE']))).toBe(true);
  });

  it('matches candidate evidence to the vehicle compatibility', () => {
    const unknownVehicle = candidate('VEHICLE_CONNECTORS_UNKNOWN', ['VEHICLE_CONNECTORS_UNKNOWN', 'ACCESS_ROUTE_UNVERIFIED']);
    expect(plan([unknownVehicle], unknownCompat())).toBe(true);
    expect(plan([unknownVehicle], knownCompat())).toBe(false);
    expect(plan([candidate('UNVERIFIED', ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED'])], unknownCompat())).toBe(false);
  });

  it('flags a candidate presented among the legacy charging stops', () => {
    const c = candidate('VERIFIED_MATCH', ['ACCESS_ROUTE_UNVERIFIED']);
    const section = ready({ outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: knownCompat(), candidates: [c], rejected: rejected() });
    const impostor = { ...legacyChargingStopsFromSection(stopsSection())[0], stationId: c.stationId };
    const issues = issuesFor(section, REQUIRED, [impostor]);
    expect(issues).toContain('a charging candidate must never appear among the charging stops');
  });

  it('requires a distance from the route and allows an unknown road detour', () => {
    const c = candidate('UNVERIFIED', ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED']);
    expect(valid({ ...c, detourDistanceMeters: null })).toBe(true);
    const { distanceFromRouteMeters: _omit, ...withoutDistance } = c;
    void _omit;
    expect(valid(withoutDistance)).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), detourDistanceMeters: null }).success).toBe(true);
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
        // Road detour UNKNOWN: null, never 0 (DEC-052).
        detourDistanceKm: null,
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

  it('carries a known road detour, and never turns an unknown one into 0', () => {
    const [known] = legacyChargingStopsFromSection(stopsSection({ stops: [{ ...chargingStop(1), detourDistanceMeters: 1_240 }] }));
    expect(known.detourDistanceKm).toBe(1.2);
    const [unknown] = legacyChargingStopsFromSection(stopsSection());
    expect(unknown.detourDistanceKm).toBeNull();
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

describe('supported connectors in requests (DEC-052)', () => {
  const route = {
    origin: { latitude: 19, longitude: 72.8 },
    destination: { latitude: 18.5, longitude: 73.8 },
    ambientTemperatureC: 28,
    hvacActive: false,
    payloadKg: 100,
  };
  const itinerary = {
    origin: { name: 'A', latitude: 19, longitude: 72.8 },
    destination: { name: 'B', latitude: 18.5, longitude: 73.8 },
    batteryCapacityKwh: 40,
    startingSocPercent: 80,
  };

  it('keeps an absent list absent (compatibility UNKNOWN) and an explicit list as sent', () => {
    expect(routePlanRequestSchema.parse(route).supportedConnectors).toBeUndefined();
    expect(PlanItineraryRequestSchema.parse(itinerary).supportedConnectors).toBeUndefined();
    expect(routePlanRequestSchema.parse({ ...route, supportedConnectors: ['CCS2', 'TYPE2'] }).supportedConnectors).toEqual(['CCS2', 'TYPE2']);
    expect(PlanItineraryRequestSchema.parse({ ...itinerary, supportedConnectors: ['CHADEMO'] }).supportedConnectors).toEqual(['CHADEMO']);
  });

  it.each([
    ['an empty list', []],
    ['a lowercase value (no case folding)', ['ccs2']],
    ['an unknown connector', ['TESLA']],
    ['a duplicate', ['CCS2', 'CCS2']],
  ])('rejects %s instead of normalizing or discarding it', (_label, supportedConnectors) => {
    expect(routePlanRequestSchema.safeParse({ ...route, supportedConnectors }).success).toBe(false);
    expect(PlanItineraryRequestSchema.safeParse({ ...itinerary, supportedConnectors }).success).toBe(false);
    expect(supportedConnectorsSchema.safeParse(supportedConnectors).success).toBe(false);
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
