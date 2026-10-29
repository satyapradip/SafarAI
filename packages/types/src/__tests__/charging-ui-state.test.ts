import { describe, it, expect } from 'vitest';
import {
  CANDIDATE_REASON_LABELS,
  CHARGING_UI_COPY,
  CONNECTOR_EVIDENCE_LABELS,
  CandidateConnectorEvidenceEnum,
  CandidateUnconfirmedReasonEnum,
  availabilityDisplay,
  candidateReasonLabels,
  candidateRoutePositionApproximate,
  chargeTimeDisplay,
  chargingPlanSchema,
  chargingStopSchema,
  dataAgeDisplay,
  deriveChargingUiState,
  detourDisplay,
  distanceFromRouteDisplay,
  moneyDisplay,
  sourceDisplay,
  tariffDisplay,
  type ChargingSection,
  type ChargingUiInput,
  type ChargingUiState,
  type EnergyAssessment,
} from '../index.js';
import { NOW, baselinePolicy, chargingCandidate, chargingStop, knownCompat, prov, rejected, stopsPlanned, unknownCompat } from './plan-fixtures.js';

/** B5 (DEC-054): the charging UI state is a pure view of the canonical charging section. */

const REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' };
const NOT_REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' };
const UNDECIDED: EnergyAssessment = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };

const ready = (data: unknown, status: 'READY' | 'STALE' = 'READY'): ChargingSection =>
  ({ status, data: chargingPlanSchema.parse(data), completedAt: NOW }) as ChargingSection;

const notRequiredPlan = () => ({ outcome: 'NOT_REQUIRED', vehicleCompatibility: knownCompat() });
const noCompatiblePlan = () => ({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', vehicleCompatibility: knownCompat(), rejected: { ...rejected(), incompatibleConnector: 2 } });
const unknownVehiclePlan = (candidates: unknown[] = [chargingCandidate(1)]) => ({
  outcome: 'COMPATIBILITY_UNKNOWN',
  vehicleCompatibility: unknownCompat(),
  candidates,
  rejected: rejected(),
});
const unverifiedStationsPlan = () => ({
  outcome: 'COMPATIBILITY_UNKNOWN',
  vehicleCompatibility: knownCompat(),
  candidates: [
    {
      ...chargingCandidate(1),
      connectorEvidence: 'UNVERIFIED',
      stopEligibility: { confirmed: false, reasons: ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED'] },
    },
  ],
  rejected: rejected(),
});

const failed = (code: string, retryable = true) =>
  ({ status: 'FAILED', error: { code, message: 'test failure', retryable } }) as ChargingSection;
const unavailable = (code: string, dependsOn: string | null = null) =>
  ({ status: 'UNAVAILABLE', reason: { code, message: null, dependsOn } }) as ChargingSection;
const notApplicable = { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } } as ChargingSection;

const derive = (charging: ChargingSection, energyAssessment: EnergyAssessment | null = REQUIRED, extra: Partial<ChargingUiInput> = {}) =>
  deriveChargingUiState({
    charging,
    energyAssessment,
    planningPolicy: energyAssessment === null ? null : baselinePolicy(),
    vehicleInputsConfirmed: true,
    ...extra,
  });

/** Every charging state a confirmed-input EV response can produce, with its energy assessment. */
const evCases: { name: string; charging: ChargingSection; energy: EnergyAssessment; kind: ChargingUiState['kind'] }[] = [
  { name: 'READY NOT_REQUIRED', charging: ready(notRequiredPlan()), energy: NOT_REQUIRED, kind: 'NOT_REQUIRED' },
  { name: 'READY STOPS_PLANNED', charging: ready(stopsPlanned()), energy: REQUIRED, kind: 'STOPS_PLANNED' },
  { name: 'READY NO_COMPATIBLE', charging: ready(noCompatiblePlan()), energy: REQUIRED, kind: 'NO_COMPATIBLE_STATION' },
  { name: 'READY COMPATIBILITY_UNKNOWN', charging: ready(unknownVehiclePlan()), energy: REQUIRED, kind: 'COMPATIBILITY_UNKNOWN' },
  { name: 'STALE NOT_REQUIRED', charging: ready(notRequiredPlan(), 'STALE'), energy: NOT_REQUIRED, kind: 'NOT_REQUIRED' },
  { name: 'STALE STOPS_PLANNED', charging: ready(stopsPlanned(), 'STALE'), energy: REQUIRED, kind: 'STOPS_PLANNED' },
  { name: 'STALE NO_COMPATIBLE', charging: ready(noCompatiblePlan(), 'STALE'), energy: REQUIRED, kind: 'NO_COMPATIBLE_STATION' },
  { name: 'STALE COMPATIBILITY_UNKNOWN', charging: ready(unknownVehiclePlan(), 'STALE'), energy: REQUIRED, kind: 'COMPATIBILITY_UNKNOWN' },
  { name: 'FAILED CHARGER_DATA_UNAVAILABLE', charging: failed('CHARGER_DATA_UNAVAILABLE'), energy: REQUIRED, kind: 'CHARGER_DATA_UNAVAILABLE' },
  { name: 'FAILED INVALID_PROVIDER_RESPONSE', charging: failed('INVALID_PROVIDER_RESPONSE'), energy: REQUIRED, kind: 'CHARGER_DATA_UNAVAILABLE' },
  { name: 'FAILED ENGINE_ERROR', charging: failed('ENGINE_ERROR', false), energy: REQUIRED, kind: 'ENGINE_ERROR' },
  { name: 'UNAVAILABLE CHARGER_DATA_UNAVAILABLE', charging: unavailable('CHARGER_DATA_UNAVAILABLE'), energy: REQUIRED, kind: 'CHARGER_DATA_UNAVAILABLE' },
  { name: 'UNAVAILABLE PROVIDER_NOT_CONFIGURED', charging: unavailable('PROVIDER_NOT_CONFIGURED'), energy: REQUIRED, kind: 'CHARGER_DATA_UNAVAILABLE' },
  { name: 'UNAVAILABLE DEPENDENCY ENERGY', charging: unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY'), energy: UNDECIDED, kind: 'NEED_UNDETERMINED' },
];

describe('deriveChargingUiState: section to UI state', () => {
  it.each(evCases)('$name -> $kind', ({ charging, energy, kind }) => {
    const state = derive(charging, energy);
    expect(state.kind).toBe(kind);
    expect(state.stale).toBe(charging.status === 'STALE');
  });

  it('NOT_APPLICABLE for a non-EV trip', () => {
    const state = derive(notApplicable, null);
    expect(state).toEqual({ kind: 'NOT_APPLICABLE', requiredWithoutStop: false, stale: false });
  });

  it('passes canonical stops and candidates through unchanged', () => {
    const stops = derive(ready(stopsPlanned()));
    expect(stops.kind === 'STOPS_PLANNED' && stops.stops).toEqual([chargingStopSchema.parse(chargingStop(1))]);
    const candidates = derive(ready(unknownVehiclePlan()));
    expect(candidates.kind === 'COMPATIBILITY_UNKNOWN' && candidates.candidates).toEqual([chargingCandidate(1)]);
  });

  it('separates a charger-data outage from an undetermined charging need', () => {
    const outage = derive(failed('CHARGER_DATA_UNAVAILABLE', true));
    expect(outage).toMatchObject({ kind: 'CHARGER_DATA_UNAVAILABLE', code: 'CHARGER_DATA_UNAVAILABLE', retryable: true });
    // An UNAVAILABLE section states no retry hint: it stays unknown, not false.
    expect(derive(unavailable('CHARGER_DATA_UNAVAILABLE'))).toMatchObject({ retryable: null });
    const need = derive(unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY'), UNDECIDED);
    expect(need).toMatchObject({ kind: 'NEED_UNDETERMINED', dependsOn: 'ENERGY', message: CHARGING_UI_COPY.needUndetermined });
  });

  it('carries the §7.7 copy on the corresponding states', () => {
    expect(derive(ready(noCompatiblePlan()))).toMatchObject({ message: CHARGING_UI_COPY.noCompatibleCharger });
    expect(derive(failed('CHARGER_DATA_UNAVAILABLE'))).toMatchObject({ message: CHARGING_UI_COPY.chargerDataUnavailable });
  });
});

describe('requiredWithoutStop: a REQUIRED plan never looks safe', () => {
  const requiredStates = evCases.filter((c) => c.energy.chargingRequirement === 'REQUIRED');

  it.each(requiredStates)('$name', ({ charging, kind }) => {
    expect(derive(charging, REQUIRED).requiredWithoutStop).toBe(kind !== 'STOPS_PLANNED');
  });

  it('is set for an INVALID result while charging is REQUIRED', () => {
    const state = derive(ready(notRequiredPlan()), REQUIRED);
    expect(state.kind).toBe('INVALID');
    expect(state.requiredWithoutStop).toBe(true);
  });

  it('does not depend on the arrival SOC', () => {
    // Candidates arriving far above the reserve still leave REQUIRED charging without a stop.
    const high = { ...chargingCandidate(1), arrivalSocPercent: { value: 95, lower: 93, upper: 97 }, reachability: { reachableWithReserve: true, arrivalMarginPercent: 80 } };
    const state = derive(ready(unknownVehiclePlan([high])), REQUIRED);
    expect(state.kind).toBe('COMPATIBILITY_UNKNOWN');
    expect(state.requiredWithoutStop).toBe(true);
  });

  it('is false when charging is not REQUIRED', () => {
    expect(derive(ready(notRequiredPlan()), NOT_REQUIRED).requiredWithoutStop).toBe(false);
    expect(derive(unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY'), UNDECIDED).requiredWithoutStop).toBe(false);
    expect(derive(ready(unknownVehiclePlan()), UNDECIDED).requiredWithoutStop).toBe(false);
  });
});

describe('never NOT_REQUIRED by accident', () => {
  it('a NOT_REQUIRED section with a REQUIRED or UNKNOWN assessment is INVALID', () => {
    expect(derive(ready(notRequiredPlan()), REQUIRED).kind).toBe('INVALID');
    expect(derive(ready(notRequiredPlan()), UNDECIDED).kind).toBe('INVALID');
  });

  it('a missing section, assessment or policy is INVALID', () => {
    const base = { energyAssessment: REQUIRED, planningPolicy: baselinePolicy(), vehicleInputsConfirmed: true };
    expect(deriveChargingUiState({ ...base, charging: undefined }).kind).toBe('INVALID');
    expect(deriveChargingUiState({ ...base, charging: null }).kind).toBe('INVALID');
    expect(deriveChargingUiState({ ...base, charging: ready(stopsPlanned()), energyAssessment: undefined }).kind).toBe('INVALID');
    expect(deriveChargingUiState({ ...base, charging: ready(stopsPlanned()), planningPolicy: undefined }).kind).toBe('INVALID');
  });

  it('a malformed section is INVALID and reports why', () => {
    const malformed = { status: 'READY', data: { outcome: 'NOT_REQUIRED' }, completedAt: NOW } as unknown as ChargingSection;
    const state = derive(malformed, NOT_REQUIRED);
    expect(state.kind).toBe('INVALID');
    expect(state.kind === 'INVALID' && state.issues.length).toBeGreaterThan(0);
    expect(state).toMatchObject({ message: CHARGING_UI_COPY.invalid });
  });

  it('a section inconsistent with the mode or policy is INVALID', () => {
    // NOT_APPLICABLE with an EV assessment, and an EV section without one.
    expect(derive(notApplicable, REQUIRED).kind).toBe('INVALID');
    expect(derive(ready(stopsPlanned()), null).kind).toBe('INVALID');
    // A stop that does not depart at the policy charging target.
    const offPolicy = { ...stopsPlanned(), stops: [{ ...chargingStop(1), departureSocPercent: 75 }] };
    expect(derive(ready(offPolicy)).kind).toBe('INVALID');
  });

  it('an empty candidate list stays COMPATIBILITY_UNKNOWN', () => {
    const state = derive(ready(unknownVehiclePlan([])));
    expect(state.kind).toBe('COMPATIBILITY_UNKNOWN');
    expect(state.kind === 'COMPATIBILITY_UNKNOWN' && state.candidates).toEqual([]);
  });
});

describe('connector prompt', () => {
  it('prompts only when the vehicle connectors are unknown', () => {
    expect(derive(ready(unknownVehiclePlan()))).toMatchObject({
      promptForConnectors: true,
      message: CHARGING_UI_COPY.compatibilityUnknownVehicle,
    });
    expect(derive(ready(unverifiedStationsPlan()))).toMatchObject({
      kind: 'COMPATIBILITY_UNKNOWN',
      promptForConnectors: false,
      message: CHARGING_UI_COPY.compatibilityUnverifiedStations,
    });
  });
});

describe('VEHICLE_INPUTS_UNCONFIRMED (trip page, DEC-054)', () => {
  const evOnly = evCases;

  it.each(evOnly)('wins over $name', ({ charging, energy }) => {
    const state = derive(charging, energy, { vehicleInputsConfirmed: false });
    expect(state).toEqual({
      kind: 'VEHICLE_INPUTS_UNCONFIRMED',
      message: CHARGING_UI_COPY.vehicleInputsUnconfirmed,
      requiredWithoutStop: false,
      stale: false,
    });
  });

  it('exposes no stops, candidates or REQUIRED verdict', () => {
    const state = derive(ready(stopsPlanned()), REQUIRED, { vehicleInputsConfirmed: false });
    expect(Object.keys(state).sort()).toEqual(['kind', 'message', 'requiredWithoutStop', 'stale']);
    expect(state.requiredWithoutStop).toBe(false);
  });

  it('does not apply to a non-EV trip', () => {
    expect(derive(notApplicable, null, { vehicleInputsConfirmed: false }).kind).toBe('NOT_APPLICABLE');
  });

  it('explains the assumed inputs and points to the Route Planner', () => {
    expect(CHARGING_UI_COPY.vehicleInputsUnconfirmed).toContain('assumed vehicle consumption and driving conditions');
    expect(CHARGING_UI_COPY.vehicleInputsUnconfirmed).toContain('Route Planner');
  });
});

describe('display helpers', () => {
  it('shows UNKNOWN availability as the §7.7 sentence', () => {
    expect(availabilityDisplay(chargingStop(1).availability)).toEqual({ known: false, text: CHARGING_UI_COPY.availabilityUnknown });
  });

  it('shows a FRESH or STALE observation with its observation time', () => {
    const observed = (freshness: 'FRESH' | 'STALE') =>
      chargingStopSchema.parse({
        ...chargingStop(1),
        availability: { state: 'AVAILABLE', availableCount: 2, totalCount: 4, freshness, provenance: prov('live-feed') },
      }).availability;
    expect(availabilityDisplay(observed('FRESH'))).toEqual({
      known: true,
      state: 'AVAILABLE',
      text: 'Available',
      counts: '2 of 4 available',
      stale: false,
      observedAt: NOW,
    });
    expect(availabilityDisplay(observed('STALE'))).toMatchObject({ known: true, stale: true, observedAt: NOW });
  });

  it('names the source and which kind of time it gave', () => {
    expect(sourceDisplay(prov('test-registry'))).toEqual({ sourceName: 'test-registry', sourceType: 'COMMERCIAL_API', time: NOW, timeKind: 'OBSERVED' });
    const fetchedOnly = { ...prov('test-registry'), observedAt: null };
    expect(sourceDisplay(fetchedOnly)).toMatchObject({ time: NOW, timeKind: 'FETCHED' });
  });

  it('keeps data freshness and charge-time estimates as different kinds of text', () => {
    const later = (minutes: number) => new Date(Date.parse(NOW) + minutes * 60_000);
    expect(dataAgeDisplay(NOW, later(0))).toBe('Updated just now');
    expect(dataAgeDisplay(NOW, later(2))).toBe('Updated 2 min ago');
    expect(dataAgeDisplay(NOW, later(130))).toBe('Updated 2 h ago');
    expect(dataAgeDisplay(NOW, later(60 * 50))).toBe('Updated 2 d ago');
    expect(dataAgeDisplay(NOW, later(5), 'FETCHED')).toBe('Fetched 5 min ago');
    expect(dataAgeDisplay('not a time', later(1))).toBeNull();

    const time = chargeTimeDisplay({ estimatedChargeSeconds: { value: 1440, lower: 1200, upper: null }, effectivePowerKw: null });
    expect(time).toEqual({ text: '~24 min charging', lowerBound: 'at least 20 min', assumesStationPower: true });
    expect(time.text).not.toMatch(/Updated|Fetched/);
    expect(chargeTimeDisplay({ estimatedChargeSeconds: { value: 600, lower: null, upper: null }, effectivePowerKw: { value: 50, lower: null, upper: null } })).toEqual({
      text: '~10 min charging',
      lowerBound: null,
      assumesStationPower: false,
    });
  });

  it('keeps unknown money unknown and always shows a known amount with its ISO code', () => {
    expect(moneyDisplay(null)).toBeNull();
    expect(tariffDisplay(null)).toBeNull();
    const cost = moneyDisplay({ amount: { value: 120, lower: null, upper: null }, currency: 'INR' });
    expect(cost).toContain('INR');
    expect(cost).toContain('120');
    expect(cost).not.toContain('₹');
    const tariff = tariffDisplay({ perKwh: 18, currency: 'INR' });
    expect(tariff).toMatch(/INR.*18.*\/kWh$/);
    expect(tariff).not.toContain('₹');
  });

  it('never shows a currency symbol in any derived state when no currency is known', () => {
    for (const { charging, energy } of evCases) {
      expect(JSON.stringify(derive(charging, energy))).not.toContain('₹');
    }
  });

  it('labels straight-line distance and unknown detours honestly', () => {
    expect(distanceFromRouteDisplay(300)).toBe('300 m from the route (straight-line, not a road detour)');
    expect(distanceFromRouteDisplay(2_340)).toBe('2.3 km from the route (straight-line, not a road detour)');
    expect(detourDisplay(null)).toBe(CHARGING_UI_COPY.detourUnknown);
    expect(detourDisplay(1_500)).toBe('1.5 km road detour');
  });
});

describe('candidates are never stops', () => {
  it('labels every unconfirmed reason and connector evidence', () => {
    for (const reason of Object.values(CandidateUnconfirmedReasonEnum)) expect(CANDIDATE_REASON_LABELS[reason]).toMatch(/\S/);
    for (const evidence of Object.values(CandidateConnectorEvidenceEnum)) expect(CONNECTOR_EVIDENCE_LABELS[evidence]).toMatch(/\S/);
    expect(candidateReasonLabels(chargingCandidate(1))).toEqual([
      CANDIDATE_REASON_LABELS.VEHICLE_CONNECTORS_UNKNOWN,
      CANDIDATE_REASON_LABELS.ACCESS_ROUTE_UNVERIFIED,
    ]);
  });

  it('marks an estimated or ambiguous route position as approximate', () => {
    expect(candidateRoutePositionApproximate(chargingCandidate(1))).toBe(false);
    const estimated = { ...chargingCandidate(1), stopEligibility: { confirmed: false as const, reasons: ['VEHICLE_CONNECTORS_UNKNOWN', 'ROUTE_POSITION_ESTIMATED'] as ('VEHICLE_CONNECTORS_UNKNOWN' | 'ROUTE_POSITION_ESTIMATED')[] } };
    expect(candidateRoutePositionApproximate(estimated)).toBe(true);
  });

  it('a candidate exposes no selected connector, charge time or cost, and never appears as a stop', () => {
    const state = derive(ready(unknownVehiclePlan([chargingCandidate(1), chargingCandidate(2)])));
    expect(state.kind).toBe('COMPATIBILITY_UNKNOWN');
    if (state.kind !== 'COMPATIBILITY_UNKNOWN') return;
    expect(state).not.toHaveProperty('stops');
    for (const c of state.candidates) {
      expect(c).not.toHaveProperty('connectorType');
      expect(c).not.toHaveProperty('estimatedChargeSeconds');
      expect(c).not.toHaveProperty('estimatedCost');
      expect(c.stopEligibility.confirmed).toBe(false);
    }
  });
});

describe('copy', () => {
  it('reproduces PAGES §7.7 exactly', () => {
    expect(CHARGING_UI_COPY.noCompatibleCharger).toBe('No compatible charger was found within the configured corridor.');
    expect(CHARGING_UI_COPY.availabilityUnknown).toBe("Availability isn't currently reported by the source.");
  });

  it('uses only the first sentence of the provider-outage copy', () => {
    expect(CHARGING_UI_COPY.chargerDataUnavailable).toBe('Live charger data is temporarily unavailable.');
    expect(CHARGING_UI_COPY.chargerDataUnavailable).not.toMatch(/saved station data/i);
  });

  it('makes no unsupported "fast charger" claim', () => {
    const all = [...Object.values(CHARGING_UI_COPY), ...Object.values(CANDIDATE_REASON_LABELS), ...Object.values(CONNECTOR_EVIDENCE_LABELS)];
    for (const text of all) expect(text).not.toMatch(/fast|DCFC|₹/i);
  });
});
