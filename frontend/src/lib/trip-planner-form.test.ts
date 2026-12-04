import { describe, expect, it } from 'vitest';
import type { TripIntentResponse } from '@safarai/types';
import { selectPlace, typePlace } from './place-selection';
import {
  draftToStore,
  emptyPlannerForm,
  formFromIntent,
  localIsoDate,
  restoreDraft,
  validatePlannerForm,
  type PlannerForm,
  type SavedVehicleOption,
} from './trip-planner-form';

const TODAY = '2026-11-02';
const pune = selectPlace({ name: 'Pune', latitude: 18.52, longitude: 73.85 })!;
const nashik = selectPlace({ name: 'Nashik', latitude: 19.99, longitude: 73.79 })!;
const saved: SavedVehicleOption[] = [{ id: 'v1', make: 'QA-Fixture', model: 'Test EV', batteryCapacityKwh: 30.2 }];

const complete = (patch: Partial<PlannerForm> = {}): PlannerForm => ({
  ...emptyPlannerForm(),
  origin: pune,
  destination: nashik,
  startDate: TODAY,
  vehicle: { kind: 'saved', vehicleId: 'v1' },
  startingSocPercent: '80',
  conditions: { ambientTemperatureC: '28', hvacActive: true, targetCabinTempC: '22', payloadKg: '150', supportedConnectors: [], consumptionKwhPer100Km: '', reservePercent: '' },
  ...patch,
});

describe('empty planner (no defaults for facts)', () => {
  it('starts with no places, date, vehicle, battery level or conditions', () => {
    const f = emptyPlannerForm();
    expect(f.origin.selected).toBeNull();
    expect(f.destination.selected).toBeNull();
    expect(f.startDate).toBe('');
    expect(f.vehicle).toBeNull();
    expect(f.startingSocPercent).toBe('');
    expect(f.conditions.ambientTemperatureC).toBe('');
    expect(f.conditions.hvacActive).toBeNull();
    expect(f.conditions.payloadKg).toBe('');
  });

  it('reports every missing input at once and submits nothing', () => {
    const r = validatePlannerForm(emptyPlannerForm(), saved, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(
        ['ambientTemperatureC', 'destination', 'hvacActive', 'origin', 'payloadKg', 'startDate', 'startingSocPercent', 'vehicle'].sort()
      );
    }
  });
});

describe('planner validation', () => {
  it('builds the exact intent and conditions from a complete form', () => {
    const r = validatePlannerForm(complete(), saved, TODAY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.intent).toMatchObject({
      mode: 'EV',
      origin: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
      destination: { name: 'Nashik', latitude: 19.99, longitude: 73.79 },
      startDate: TODAY,
      durationDays: 1,
      evParams: { vehicleModel: 'QA-Fixture Test EV', batteryCapacityKwh: 30.2, startingSocPercent: 80 },
    });
    expect(r.conditions).toMatchObject({ ambientTemperatureC: 28, hvacActive: true, targetCabinTempC: 22, payloadKg: 150 });
  });

  it('rejects identical places, a typed-but-unselected place and a past date', () => {
    const same = validatePlannerForm(complete({ destination: pune }), saved, TODAY);
    expect(!same.ok && same.errors.destination).toMatch(/same place/);
    const typed = validatePlannerForm(complete({ destination: typePlace('Nashik') }), saved, TODAY);
    expect(!typed.ok && typed.errors.destination).toBeTruthy();
    const past = validatePlannerForm(complete({ startDate: '2026-11-01' }), saved, TODAY);
    expect(!past.ok && past.errors.startDate).toMatch(/past/);
  });

  it('validates typed vehicle facts and the battery level bounds', () => {
    const manual = validatePlannerForm(complete({ vehicle: { kind: 'manual' }, manualVehicleName: 'X', manualCapacityKwh: '2' }), saved, TODAY);
    expect(!manual.ok && Object.keys(manual.errors).sort()).toEqual(['manualCapacityKwh', 'manualVehicleName']);
    const ok = validatePlannerForm(complete({ vehicle: { kind: 'manual' }, manualVehicleName: 'My EV', manualCapacityKwh: '40' }), saved, TODAY);
    expect(ok.ok && ok.intent.evParams).toMatchObject({ vehicleModel: 'My EV', batteryCapacityKwh: 40 });
    for (const soc of ['', '4', '101', 'abc']) {
      const r = validatePlannerForm(complete({ startingSocPercent: soc }), saved, TODAY);
      expect(!r.ok && r.errors.startingSocPercent).toBeTruthy();
    }
  });

  it('a saved vehicle that no longer exists (or has no capacity) is not used', () => {
    const r = validatePlannerForm(complete({ vehicle: { kind: 'saved', vehicleId: 'gone' } }), saved, TODAY);
    expect(!r.ok && r.errors.vehicle).toBeTruthy();
  });

  it('a petrol trip needs no vehicle facts or conditions and sends no EV parameters', () => {
    const r = validatePlannerForm({ ...complete(), mode: 'PETROL', vehicle: null, startingSocPercent: '', conditions: emptyPlannerForm().conditions }, saved, TODAY);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.intent.evParams).toBeUndefined();
      expect(r.conditions).toBeNull();
    }
  });
});

describe('draft storage', () => {
  it('stores places, dates and preferences — never vehicle facts, battery level or conditions', () => {
    const stored = JSON.parse(draftToStore(complete({ vehicle: { kind: 'manual' }, manualVehicleName: 'My EV', manualCapacityKwh: '40' })));
    expect(Object.keys(stored).sort()).toEqual(
      ['budgetTier', 'departureTime', 'destination', 'dietaryPreferences', 'durationDays', 'groupType', 'interests', 'mode', 'origin', 'startDate', 'travelerCount'].sort()
    );
    const restored = restoreDraft(JSON.stringify(stored), emptyPlannerForm());
    expect(restored.origin).toEqual(pune);
    expect(restored.vehicle).toBeNull();
    expect(restored.startingSocPercent).toBe('');
  });

  it('reads v3 drafts with their selection and v2 places as text only', () => {
    const v3 = restoreDraft(JSON.stringify({ originDraft: pune, destinationDraft: { query: 'Nash', selected: null } }), emptyPlannerForm());
    expect(v3.origin).toEqual(pune);
    expect(v3.destination).toEqual({ query: 'Nash', selected: null });
    const v2 = restoreDraft(JSON.stringify({ origin: { name: 'Pune', latitude: 1, longitude: 1 } }), emptyPlannerForm());
    expect(v2.origin).toEqual({ query: 'Pune', selected: null });
  });

  it('ignores unreadable or out-of-range stored values', () => {
    expect(restoreDraft('nope', emptyPlannerForm())).toEqual(emptyPlannerForm());
    const r = restoreDraft(JSON.stringify({ durationDays: 99, travelerCount: 0, groupType: 'ARMY', interests: ['X'] }), emptyPlannerForm());
    expect(r).toMatchObject({ durationDays: 1, travelerCount: 2, groupType: 'COUPLE', interests: ['NATURE', 'FOOD'] });
  });
});

describe('replanning a stored plan', () => {
  const intent: TripIntentResponse['intent'] = {
    mode: 'EV',
    origin: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
    destination: { name: 'Nashik', latitude: 19.99, longitude: 73.79 },
    startDate: '2026-11-05',
    durationDays: 2,
    groupType: 'FAMILY',
    travelerCount: 4,
    budgetTier: 'BUDGET',
    dietaryPreferences: ['PURE_VEG'],
    interests: ['HERITAGE'],
    evParams: { vehicleModel: 'QA-Fixture Test EV', batteryCapacityKwh: 30.2, startingSocPercent: 80, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' },
  };

  it('restores the earlier entries but asks for the battery level again', () => {
    const f = formFromIntent({ ...intent, evParams: { ...intent.evParams!, savedVehicleId: 'v1' } }, saved, emptyPlannerForm());
    expect(f.origin).toEqual(pune);
    expect(f.vehicle).toEqual({ kind: 'saved', vehicleId: 'v1' });
    expect(f.startingSocPercent).toBe('');
    expect(f).toMatchObject({ startDate: '2026-11-05', durationDays: 2, travelerCount: 4, groupType: 'FAMILY' });
  });

  it.each([undefined, 'removed-vehicle'])('restores manual inputs when the saved vehicle ID is %s', (savedVehicleId) => {
    const f = formFromIntent({ ...intent, evParams: { ...intent.evParams!, savedVehicleId } }, saved, emptyPlannerForm());
    expect(f.vehicle).toEqual({ kind: 'manual' });
    expect(f.manualVehicleName).toBe('QA-Fixture Test EV');
    expect(f.manualCapacityKwh).toBe('30.2');
  });
});

describe('local date', () => {
  it('formats the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('departure time and start date (DEC-072)', () => {
  it('sends a stated departure time and omits an empty one, which is never defaulted here', () => {
    const stated = validatePlannerForm({ ...complete(), departureTime: '06:30' }, saved, TODAY);
    expect(stated.ok && stated.intent.departureTime).toBe('06:30');
    const empty = validatePlannerForm({ ...complete(), departureTime: '' }, saved, TODAY);
    expect(empty.ok && 'departureTime' in empty.intent).toBe(false);
  });

  it('rejects an unreadable departure time', () => {
    const r = validatePlannerForm({ ...complete(), departureTime: '25:00' }, saved, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.departureTime).toBeTruthy();
  });

  it('rejects a calendar date that does not exist', () => {
    const r = validatePlannerForm({ ...complete(), startDate: '2030-02-31' }, saved, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.startDate).toBeTruthy();
  });

  it('keeps the departure time in the draft and reads it back', () => {
    const restored = restoreDraft(draftToStore({ ...emptyPlannerForm(), departureTime: '05:45' }), emptyPlannerForm());
    expect(restored.departureTime).toBe('05:45');
  });
});
