import { describe, it, expect } from 'vitest';
import {
  CHARGING_UI_COPY,
  POLICY_SOURCE_LABELS,
  chargingPlanSchema,
  itineraryChargingNotice,
  itineraryChargingUiState,
  itineraryDaysForDisplay,
  itineraryVehicleInputsConfirmed,
  resolvePlanningPolicy,
  resolvedPolicyDisplay,
  type ChargingSection,
  type EnergyAssessment,
  type ItineraryItemDto,
  type TripItineraryResponse,
} from '../index.js';
import { NOW, baselinePolicy, chargingCandidate, rejected, stopsPlanned, unknownCompat } from './plan-fixtures.js';

/** B6 CP7 (DEC-055): an itinerary page's charging state comes from the notice and the canonical section only. */

const REQUIRED: EnergyAssessment = { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' };
const UNDECIDED: EnergyAssessment = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };

const ready = (data: unknown): ChargingSection => ({ status: 'READY', data: chargingPlanSchema.parse(data), completedAt: NOW }) as ChargingSection;
const unknownVehicle = () =>
  ready({ outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: unknownCompat(), candidates: [chargingCandidate(1)], rejected: rejected() });
const chargerDataFailed = { status: 'FAILED', error: { code: 'CHARGER_DATA_UNAVAILABLE', message: 'down', retryable: true } } as ChargingSection;
const dependencyUnavailable = { status: 'UNAVAILABLE', reason: { code: 'DEPENDENCY_UNAVAILABLE', message: null, dependsOn: 'ENERGY' } } as ChargingSection;
const notApplicable = { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } } as ChargingSection;

/** The charging fields of an itinerary, with a notice that is the true projection of them. */
const fields = (charging: ChargingSection, energyAssessment: EnergyAssessment | null, vehicleInputsConfirmed: boolean) => ({
  charging,
  energyAssessment,
  planningPolicy: energyAssessment === null ? null : baselinePolicy(),
  chargingNotice: itineraryChargingNotice({ charging, energyAssessment, vehicleInputsConfirmed }),
});

describe('itineraryChargingUiState: B5 states, with the notice deciding input confirmation', () => {
  it('confirmed, REQUIRED and no stop: requiredWithoutStop (unknown connectors)', () => {
    const state = itineraryChargingUiState(fields(unknownVehicle(), REQUIRED, true));
    expect(state.kind).toBe('COMPATIBILITY_UNKNOWN');
    expect(state.requiredWithoutStop).toBe(true);
  });

  it('confirmed, station query FAILED: CHARGER_DATA_UNAVAILABLE', () => {
    const state = itineraryChargingUiState(fields(chargerDataFailed, REQUIRED, true));
    expect(state).toMatchObject({ kind: 'CHARGER_DATA_UNAVAILABLE', code: 'CHARGER_DATA_UNAVAILABLE', message: CHARGING_UI_COPY.chargerDataUnavailable });
    expect(state.requiredWithoutStop).toBe(true);
  });

  it('confirmed, UNAVAILABLE DEPENDENCY_UNAVAILABLE: NEED_UNDETERMINED', () => {
    const state = itineraryChargingUiState(fields(dependencyUnavailable, UNDECIDED, true));
    expect(state).toMatchObject({ kind: 'NEED_UNDETERMINED', dependsOn: 'ENERGY' });
  });

  it('confirmed planned stop: the deterministic canonical stops, unchanged', () => {
    const plan = chargingPlanSchema.parse(stopsPlanned());
    const state = itineraryChargingUiState(fields(ready(plan), REQUIRED, true));
    expect(state.kind).toBe('STOPS_PLANNED');
    if (state.kind === 'STOPS_PLANNED' && plan.outcome === 'STOPS_PLANNED') expect(state.stops).toEqual(plan.stops);
    expect(state.requiredWithoutStop).toBe(false);
  });

  it('non-EV: NOT_APPLICABLE', () => {
    expect(itineraryChargingUiState(fields(notApplicable, null, false)).kind).toBe('NOT_APPLICABLE');
  });

  for (const [name, charging, energy] of [
    ['REQUIRED, no stop', unknownVehicle(), REQUIRED],
    ['charger data unavailable', chargerDataFailed, REQUIRED],
    ['dependency unavailable', dependencyUnavailable, UNDECIDED],
    ['planned stops', ready(stopsPlanned()), REQUIRED],
  ] as const) {
    it(`unconfirmed EV inputs (${name}): VEHICLE_INPUTS_UNCONFIRMED, no verdict, stop or candidate`, () => {
      const state = itineraryChargingUiState(fields(charging, energy, false));
      expect(state).toEqual({ kind: 'VEHICLE_INPUTS_UNCONFIRMED', message: CHARGING_UI_COPY.vehicleInputsUnconfirmed, requiredWithoutStop: false, stale: false });
    });
  }
});

describe('itineraryVehicleInputsConfirmed: fails closed', () => {
  it('true only for a valid notice that says confirmed and matches the charging result', () => {
    expect(itineraryVehicleInputsConfirmed(fields(unknownVehicle(), REQUIRED, true))).toBe(true);
    expect(itineraryVehicleInputsConfirmed(fields(unknownVehicle(), REQUIRED, false))).toBe(false);
  });

  it('a missing notice (an older cached itinerary) is unconfirmed', () => {
    const { chargingNotice: _omitted, ...withoutNotice } = fields(unknownVehicle(), REQUIRED, true);
    void _omitted;
    expect(itineraryVehicleInputsConfirmed(withoutNotice)).toBe(false);
    expect(itineraryChargingUiState(withoutNotice).kind).toBe('VEHICLE_INPUTS_UNCONFIRMED');
  });

  it('a notice that claims confirmation but does not match the charging result is unconfirmed', () => {
    const base = fields(unknownVehicle(), REQUIRED, true);
    // Claims a NOT_REQUIRED outcome the section does not have.
    const mismatched = { ...base, chargingNotice: { ...base.chargingNotice, outcome: 'STOPS_PLANNED' as const } };
    expect(itineraryVehicleInputsConfirmed(mismatched)).toBe(false);
    // A malformed notice.
    expect(itineraryVehicleInputsConfirmed({ ...base, chargingNotice: { vehicleInputsConfirmed: true } as never })).toBe(false);
    // Missing charging data.
    expect(itineraryVehicleInputsConfirmed({ ...base, charging: undefined })).toBe(false);
  });
});

describe('narrative, legacy fields and items never decide the charging state', () => {
  const chargingItem: ItineraryItemDto = {
    id: 'item-d1-charge',
    timeSlot: '10:00 AM - 10:40 AM',
    type: 'CHARGING_STOP',
    title: '⚡ Charging stop at Fixture Station',
    description: 'Fixture Network · CCS2',
    locationName: 'Fixture Station',
    coordinates: { latitude: 18.8, longitude: 73.3 },
    durationMinutes: 40,
    estimatedCost: null,
  };
  const foodItem: ItineraryItemDto = { ...chargingItem, id: 'item-d1-food', type: 'FOOD_STOP', title: 'Lunch', description: 'No charging needed today; the battery has sufficient range.', locationName: 'Dhaba' };
  const itinerary = (charging: ChargingSection, confirmed: boolean) =>
    ({
      ...fields(charging, REQUIRED, confirmed),
      title: 'Fast charging guaranteed at every stop',
      days: [{ dayNumber: 1, date: '2026-11-02', theme: 'Charging is not required', summary: 'Plenty of charge.', distanceKm: 75, estimatedDriveTimeMinutes: 75, items: [foodItem, chargingItem] }],
      // Legacy fields a stale client or cache could still carry.
      chargingStops: [{ stationName: 'Legacy Station' }],
      isChargingRequired: false,
    }) as unknown as TripItineraryResponse;

  it('the state comes from the canonical section, whatever the narrative or legacy fields say', () => {
    const withNoise = itineraryChargingUiState(itinerary(unknownVehicle(), true));
    expect(withNoise).toEqual(itineraryChargingUiState(fields(unknownVehicle(), REQUIRED, true)));
    expect(withNoise.requiredWithoutStop).toBe(true);
    // Unconfirmed stays unconfirmed even with a charging item and "not required" narrative.
    expect(itineraryChargingUiState(itinerary(unknownVehicle(), false)).kind).toBe('VEHICLE_INPUTS_UNCONFIRMED');
  });

  it('unconfirmed: CHARGING_STOP items are hidden from the displayed days; other items are untouched', () => {
    const days = itineraryDaysForDisplay(itinerary(ready(stopsPlanned()), false));
    expect(days[0].items.map((i) => i.id)).toEqual(['item-d1-food']);
    expect(days[0].items[0]).toBe(foodItem);
  });

  it('confirmed: the itinerary\'s days are shown as they are', () => {
    const it = itinerary(ready(stopsPlanned()), true);
    expect(itineraryDaysForDisplay(it)).toBe(it.days);
  });

  it('a notice that cannot be trusted hides charging items too', () => {
    const it = itinerary(ready(stopsPlanned()), true);
    const untrusted = { ...it, chargingNotice: { ...it.chargingNotice, outcome: 'NOT_REQUIRED' } } as TripItineraryResponse;
    expect(itineraryDaysForDisplay(untrusted)[0].items.some((i) => i.type === 'CHARGING_STOP')).toBe(false);
  });
});

describe('reserve provenance labels (B5 resolvedPolicyDisplay; full coverage in planner-request.test.ts)', () => {
  it('shows the resolved reserve with a user-facing label, never an internal enum name', () => {
    // A chosen reserve at most the default target arrival SOC (20%), and a configured non-15 default.
    const chosen = resolvePlanningPolicy({ minimumArrivalSocPercent: 20 });
    const fallback = resolvePlanningPolicy({}, { minimumArrivalSocPercent: 18, targetArrivalSocPercent: 20, chargingTargetSocPercent: 70 });
    if (!chosen.ok || !fallback.ok) throw new Error('policies must resolve');

    expect(resolvedPolicyDisplay(chosen.policy).minimumArrivalSocPercent).toEqual({ value: 20, source: 'USER_SELECTED', sourceLabel: 'Your choice' });
    expect(resolvedPolicyDisplay(fallback.policy).minimumArrivalSocPercent).toEqual({ value: 18, source: 'SYSTEM_DEFAULT', sourceLabel: 'System default' });
    for (const label of Object.values(POLICY_SOURCE_LABELS)) expect(label).not.toMatch(/^[A-Z_]+$/);
  });
});
