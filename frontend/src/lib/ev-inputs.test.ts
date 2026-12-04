import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EV_FACTS_REQUIRED,
  emptyEvDraft,
  missingEvFacts,
  parsePositiveInput,
  parseSocInput,
  plannerVehicleFields,
  toEvParams,
} from './ev-inputs';
import { TripPlanUnavailableError, requireEvItineraryFacts } from './trip-session';

// R1-G5 (D5): real-trip EV planning never uses a default vehicle, capacity, consumption or SOC, and never
// sends an invented vehicle id. Missing facts stop the plan with a recovery path.

describe('wizard EV draft', () => {
  it('starts with no preset and no SOC; nothing is a valid intent until chosen', () => {
    const draft = emptyEvDraft();
    expect(draft).toMatchObject({ vehicleModel: null, batteryCapacityKwh: null, startingSocPercent: null });
    expect(toEvParams(draft)).toBeNull();
    expect(missingEvFacts(draft)).toEqual(['vehicle', 'startingSocPercent']);
  });

  it('a selected preset alone is not enough: the SOC must be entered', () => {
    const draft = { ...emptyEvDraft(), vehicleModel: 'Tata Nexon EV Max', batteryCapacityKwh: 40.5 };
    expect(toEvParams(draft)).toBeNull();
    expect(missingEvFacts(draft)).toEqual(['startingSocPercent']);
  });

  it('explicit choices become exactly those EV parameters', () => {
    const draft = { ...emptyEvDraft(), vehicleModel: 'My EV', batteryCapacityKwh: 60, startingSocPercent: 64 };
    expect(toEvParams(draft)).toEqual({ vehicleModel: 'My EV', batteryCapacityKwh: 60, startingSocPercent: 64, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' });
  });

  it('typed inputs: empty or invalid is "not entered", never a number', () => {
    expect(parseSocInput('')).toBeNull();
    expect(parseSocInput('abc')).toBeNull();
    expect(parseSocInput('101')).toBeNull();
    expect(parseSocInput('0')).toBe(0);
    expect(parseSocInput('72.5')).toBe(72.5);
    expect(parsePositiveInput('0')).toBeNull();
    expect(parsePositiveInput('40.5')).toBe(40.5);
  });
});

describe('route planner request fields', () => {
  const none = { savedVehicleId: null, intentCapacityKwh: null, typedCapacityKwh: null, typedConsumptionKwhKm: null, startingSocPercent: null };

  it('nothing entered: capacity and SOC are missing; no default is filled in', () => {
    expect(plannerVehicleFields(none)).toEqual({ ok: false, missing: ['batteryCapacityKwh', 'currentSocPercent'] });
  });

  it('a saved vehicle without an entered SOC is still missing the SOC (its stored value is never used)', () => {
    expect(plannerVehicleFields({ ...none, savedVehicleId: 'veh-1' })).toEqual({ ok: false, missing: ['currentSocPercent'] });
  });

  it('a saved vehicle with an entered SOC sends its id and the SOC only', () => {
    expect(plannerVehicleFields({ ...none, savedVehicleId: 'veh-1', startingSocPercent: 70 })).toEqual({
      ok: true,
      fields: { vehicleId: 'veh-1', currentSocPercent: 70 },
    });
  });

  it('a guest sends typed facts and never a vehicle id; consumption only when typed', () => {
    expect(plannerVehicleFields({ ...none, typedCapacityKwh: 40, startingSocPercent: 80 })).toEqual({
      ok: true,
      fields: { batteryCapacityKwh: 40, currentSocPercent: 80 },
    });
    expect(plannerVehicleFields({ ...none, typedCapacityKwh: 40, typedConsumptionKwhKm: 0.16, startingSocPercent: 80 })).toEqual({
      ok: true,
      fields: { batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.16, currentSocPercent: 80 },
    });
  });

  it('the intent\'s entered capacity is used when present', () => {
    expect(plannerVehicleFields({ ...none, intentCapacityKwh: 60, typedCapacityKwh: 40, startingSocPercent: 64 })).toMatchObject({
      ok: true,
      fields: { batteryCapacityKwh: 60, currentSocPercent: 64 },
    });
  });
});

describe('itinerary EV facts', () => {
  it('without capacity or SOC the itinerary is not requested (EV_INPUT_REQUIRED), with a recovery message', () => {
    for (const facts of [undefined, null, {}, { batteryCapacityKwh: 60 }, { startingSocPercent: 64 }]) {
      expect(() => requireEvItineraryFacts(facts)).toThrow(TripPlanUnavailableError);
    }
    try {
      requireEvItineraryFacts({});
    } catch (err) {
      expect(err).toMatchObject({ reason: 'EV_INPUT_REQUIRED' });
      expect((err as Error).message).toMatch(/Nothing has been planned/);
    }
    expect(requireEvItineraryFacts({ batteryCapacityKwh: 60, startingSocPercent: 64 })).toEqual({ batteryCapacityKwh: 60, startingSocPercent: 64 });
    expect(EV_FACTS_REQUIRED).toMatch(/Nothing has been planned/);
  });
});

describe('source guards (R1-G5)', () => {
  const srcDir = fileURLToPath(new URL('..', import.meta.url));
  const read = (rel: string) => readFileSync(join(srcDir, rel), 'utf8');

  // DEC-065: the one-page planner replaces the wizard and its EV selector. Its rules are unit-tested in
  // lib/trip-planner-form.test.ts (no default vehicle, SOC or conditions; nothing vehicle-related is stored).
  it('the planner has no default EV parameters, no preset catalogue and restores no stored vehicle facts', () => {
    const page = read('app/trips/plan/page.tsx');
    const form = read('lib/trip-planner-form.ts');
    expect(page).not.toMatch(/DEFAULT_EV_PARAMS|POPULAR_EVS|batteryCapacityKwh: 40\.5|startingSocPercent: 90|type="range"/);
    expect(page).toMatch(/useState<PlannerForm>\(emptyPlannerForm\)/);
    expect(form).toMatch(/startingSocPercent: '',/);
    expect(form).toMatch(/vehicle: null,/);
    // The stored draft carries no vehicle, battery or condition fields.
    const draft = form.slice(form.indexOf('export function draftToStore'), form.indexOf('const oneOf'));
    expect(draft).not.toMatch(/vehicle|SocPercent|conditions|Capacity/);
  });

  it('the planner makes no range guarantee', () => {
    expect(read('app/trips/plan/page.tsx')).not.toMatch(/guarantee zero range anxiety|never risk a zero-battery|range anxiety/i);
  });

  it('the route planner has no fallback vehicles, ids, capacity, consumption or SOC', () => {
    const planner = read('app/(dashboard)/routes/planner/page.tsx');
    expect(planner).not.toMatch(/DEFAULT_VEHICLES|11111111-1111|22222222-2222|33333333-3333|\?\? 50\b|\|\| 0\.15|useState<number>\(75\)|startingSocPercent \?\? 85/);
    expect(planner).toMatch(/plannerVehicleFields\(/);
    expect(planner).toMatch(/useState<number \| null>\(null\)/);
  });

  it('trip results send no default vehicle facts (route plan and itinerary use the intent only)', () => {
    const page = read('app/trips/[id]/page.tsx');
    const results = read('lib/trip-results.ts');
    const plan = read('lib/trip-plan.ts');
    expect(page + results + plan).not.toMatch(/batteryCapacityKwh: 40\.5|startingSocPercent: 85|\?\? 0\.145|\?\? 28|\?\? 150/);
    expect(results).toMatch(/requireEvItineraryFacts\(intent\.evParams\)/);
    expect(plan).toMatch(/currentSocPercent: ev\.startingSocPercent,\s*batteryCapacityKwh: ev\.batteryCapacityKwh,/);
  });
});
