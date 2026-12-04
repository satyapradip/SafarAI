import type {
  BudgetTier,
  DietaryPreference,
  GroupType,
  TripInterest,
  TripIntentRequest,
  TripIntentResponse,
  TripMode,
} from '@safarai/types';
import { isIsoCalendarDate } from '@safarai/types';
import {
  EMPTY_PLACE,
  SAME_PLACE_MESSAGE,
  placeIssueMessage,
  queryOnlyDraft,
  restorePlaceDraft,
  routeSelection,
  selectPlace,
  type PlaceDraft,
} from './place-selection';
import { parseConditions, type ConditionField, type ConditionsDraft, type TripConditions, EMPTY_CONDITIONS_DRAFT } from './trip-plan';

/**
 * The trip planner form (DEC-065). One page, every input visible, validated before anything is sent:
 * places chosen from search results, a start date, the vehicle (an explicitly chosen saved vehicle or typed
 * facts — no preset catalogue, no default), the starting battery level typed for this trip, and for an EV the
 * trip conditions `POST /routes/plan` needs. Itinerary preferences use the intent's own schema values.
 */

/** One of the signed-in traveler's own vehicles (GET /vehicles); only these facts are read. */
export interface SavedVehicleOption {
  id: string;
  make: string;
  model: string;
  batteryCapacityKwh: number;
}

export type VehicleChoice = { kind: 'saved'; vehicleId: string } | { kind: 'manual' } | null;

export interface PlannerForm {
  mode: TripMode;
  origin: PlaceDraft;
  destination: PlaceDraft;
  startDate: string;
  /** "HH:mm", or empty when not stated (the plan then reports a labelled assumption). */
  departureTime: string;
  durationDays: number;
  vehicle: VehicleChoice;
  manualVehicleName: string;
  manualCapacityKwh: string;
  startingSocPercent: string;
  conditions: ConditionsDraft;
  travelerCount: number;
  groupType: GroupType;
  budgetTier: BudgetTier;
  dietaryPreferences: DietaryPreference[];
  interests: TripInterest[];
}

/** The intent schema's own defaults for the itinerary preferences (shown, editable, never hidden). */
export const PREFERENCE_DEFAULTS = {
  travelerCount: 2,
  groupType: 'COUPLE' as GroupType,
  budgetTier: 'BALANCED' as BudgetTier,
  dietaryPreferences: ['LOCAL_FLAVORS'] as DietaryPreference[],
  interests: ['NATURE', 'FOOD'] as TripInterest[],
};

export const DURATION_LIMITS = { min: 1, max: 7 } as const;
export const SOC_LIMITS = { min: 5, max: 100 } as const;
export const TRAVELER_LIMITS = { min: 1, max: 15 } as const;

export function emptyPlannerForm(): PlannerForm {
  return {
    mode: 'EV',
    origin: EMPTY_PLACE,
    destination: EMPTY_PLACE,
    startDate: '',
    departureTime: '',
    durationDays: 1,
    vehicle: null,
    manualVehicleName: '',
    manualCapacityKwh: '',
    startingSocPercent: '',
    conditions: EMPTY_CONDITIONS_DRAFT,
    ...PREFERENCE_DEFAULTS,
  };
}

export type PlannerField =
  | 'origin'
  | 'destination'
  | 'startDate'
  | 'departureTime'
  | 'durationDays'
  | 'vehicle'
  | 'manualVehicleName'
  | 'manualCapacityKwh'
  | 'startingSocPercent'
  | 'travelerCount'
  | ConditionField;

export type PlannerErrors = Partial<Record<PlannerField, string>>;

/** Today's date as YYYY-MM-DD in the traveler's local time. */
export function localIsoDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function vehicleFacts(
  form: PlannerForm,
  saved: readonly SavedVehicleOption[],
  errors: PlannerErrors
): { vehicleModel: string; batteryCapacityKwh: number; savedVehicleId?: string } | null {
  if (form.vehicle === null) {
    errors.vehicle = 'Choose your vehicle, or enter its details.';
    return null;
  }
  if (form.vehicle.kind === 'saved') {
    const vehicleId = form.vehicle.vehicleId;
    const v = saved.find((s) => s.id === vehicleId);
    const capacity = Number(v?.batteryCapacityKwh);
    if (!v || !Number.isFinite(capacity) || capacity <= 0) {
      errors.vehicle = 'This saved vehicle has no battery capacity on record. Enter the vehicle details instead.';
      return null;
    }
    return { vehicleModel: `${v.make} ${v.model}`.trim(), batteryCapacityKwh: capacity, savedVehicleId: v.id };
  }
  const name = form.manualVehicleName.trim();
  const capacity = Number(form.manualCapacityKwh);
  let ok = true;
  if (name.length < 2 || name.length > 60) {
    errors.manualVehicleName = 'Enter the vehicle name (2 to 60 characters).';
    ok = false;
  }
  if (form.manualCapacityKwh.trim() === '' || !Number.isFinite(capacity) || capacity < 5 || capacity > 250) {
    errors.manualCapacityKwh = 'Enter the battery capacity from your vehicle documents (5 to 250 kWh).';
    ok = false;
  }
  return ok ? { vehicleModel: name, batteryCapacityKwh: capacity } : null;
}

/**
 * Validates the whole form. Returns every problem at once, or the exact intent and (for an EV) the trip
 * conditions to submit. Nothing is defaulted that the traveler did not see.
 */
export function validatePlannerForm(
  form: PlannerForm,
  saved: readonly SavedVehicleOption[],
  today: string
): { ok: true; intent: TripIntentRequest; conditions: TripConditions | null } | { ok: false; errors: PlannerErrors } {
  const errors: PlannerErrors = {};
  const selection = routeSelection(form.origin, form.destination);
  if (selection.originIssue) errors.origin = placeIssueMessage('origin', selection.originIssue);
  if (selection.destinationIssue) errors.destination = placeIssueMessage('destination', selection.destinationIssue);
  if (!selection.originIssue && !selection.destinationIssue && selection.samePlace) errors.destination = SAME_PLACE_MESSAGE;

  if (!isIsoCalendarDate(form.startDate)) errors.startDate = 'Choose the date you set off.';
  else if (form.startDate < today) errors.startDate = 'The start date is in the past. Choose today or a later date.';
  if (form.departureTime !== '' && !CLOCK_TIME.test(form.departureTime)) errors.departureTime = 'Enter the time you leave, or leave it empty.';
  if (!Number.isInteger(form.durationDays) || form.durationDays < DURATION_LIMITS.min || form.durationDays > DURATION_LIMITS.max) {
    errors.durationDays = `Choose ${DURATION_LIMITS.min} to ${DURATION_LIMITS.max} days.`;
  }
  if (!Number.isInteger(form.travelerCount) || form.travelerCount < TRAVELER_LIMITS.min || form.travelerCount > TRAVELER_LIMITS.max) {
    errors.travelerCount = `Enter ${TRAVELER_LIMITS.min} to ${TRAVELER_LIMITS.max} travellers.`;
  }

  let ev: TripIntentRequest['evParams'];
  let conditions: TripConditions | null = null;
  if (form.mode === 'EV') {
    const facts = vehicleFacts(form, saved, errors);
    const soc = form.startingSocPercent.trim() === '' ? NaN : Number(form.startingSocPercent);
    if (!Number.isFinite(soc) || soc < SOC_LIMITS.min || soc > SOC_LIMITS.max) {
      errors.startingSocPercent = `Enter your battery level now (${SOC_LIMITS.min} to ${SOC_LIMITS.max} %).`;
    }
    const parsed = parseConditions(form.conditions);
    if (!parsed.ok) Object.assign(errors, parsed.errors);
    else conditions = parsed.conditions;
    if (facts && Number.isFinite(soc)) {
      // The intent schema's own defaults for the itinerary's arrival target and comfort level.
      ev = { ...facts, startingSocPercent: soc, targetArrivalSocPercent: 15, acComfortLevel: 'NORMAL' };
    }
  }

  if (Object.keys(errors).length > 0 || !selection.origin || !selection.destination) return { ok: false, errors };
  return {
    ok: true,
    intent: {
      mode: form.mode,
      origin: selection.origin,
      destination: selection.destination,
      startDate: form.startDate,
      ...(form.departureTime ? { departureTime: form.departureTime } : {}),
      durationDays: form.durationDays,
      groupType: form.groupType,
      travelerCount: form.travelerCount,
      budgetTier: form.budgetTier,
      dietaryPreferences: form.dietaryPreferences,
      interests: form.interests,
      ...(form.mode === 'EV' ? { evParams: ev } : {}),
    },
    conditions,
  };
}

/** The order in which fields are reported, so the first error can take focus. */
export const FIELD_ORDER: PlannerField[] = [
  'origin',
  'destination',
  'startDate',
  'departureTime',
  'durationDays',
  'vehicle',
  'manualVehicleName',
  'manualCapacityKwh',
  'startingSocPercent',
  'ambientTemperatureC',
  'hvacActive',
  'targetCabinTempC',
  'payloadKg',
  'consumptionKwhPer100Km',
  'reservePercent',
  'travelerCount',
];

// ---------- Draft persistence (this device): places, dates, mode and preferences only ----------

/**
 * v4 stores no vehicle facts, battery level or trip conditions (R1-G5: a stored value may be old, and the battery
 * level is a live state). Places are stored as { query, selected } like v3, whose places are still read.
 */
export const DRAFT_STORAGE_KEY = 'safarai_trip_planner_v4';
export const LEGACY_DRAFT_KEYS = ['safarai_trip_intent_v3', 'safarai_trip_intent_v2'] as const;

export function draftToStore(form: PlannerForm): string {
  return JSON.stringify({
    mode: form.mode,
    origin: form.origin,
    destination: form.destination,
    startDate: form.startDate,
    departureTime: form.departureTime,
    durationDays: form.durationDays,
    travelerCount: form.travelerCount,
    groupType: form.groupType,
    budgetTier: form.budgetTier,
    dietaryPreferences: form.dietaryPreferences,
    interests: form.interests,
  });
}

const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
const listOf = <T extends string>(value: unknown, allowed: readonly T[]): T[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((v): v is T => typeof v === 'string' && (allowed as readonly string[]).includes(v));
  return items.length > 0 ? [...new Set(items)] : undefined;
};

export const GROUP_TYPES: readonly GroupType[] = ['SOLO', 'COUPLE', 'FAMILY', 'FRIENDS'];
export const BUDGET_TIERS: readonly BudgetTier[] = ['BUDGET', 'BALANCED', 'LUXURY'];
export const DIETARY_OPTIONS: readonly DietaryPreference[] = ['ANY', 'PURE_VEG', 'LOCAL_FLAVORS', 'JAIN', 'HALAL', 'VEGAN'];
export const INTEREST_OPTIONS: readonly TripInterest[] = ['HERITAGE', 'NATURE', 'FOOD', 'BEACHES', 'ADVENTURE', 'SPIRITUAL'];

/**
 * One stored place, by storage generation: v4 `{ query, selected }` and v3 `originDraft` are restored with their
 * selection when it still matches its text; a v2 bare waypoint comes back as search text only (its coordinates
 * could belong to an earlier selection).
 */
function storedPlace(v4: unknown, v3: unknown): PlaceDraft {
  if (v3 !== undefined) return restorePlaceDraft(v3);
  if (v4 && typeof v4 === 'object' && 'query' in v4) return restorePlaceDraft(v4);
  return queryOnlyDraft((v4 as { name?: unknown } | null | undefined)?.name);
}

/** Restores a stored draft over an empty form; anything unreadable is ignored, vehicle facts are never read. */
export function restoreDraft(raw: string | null, base: PlannerForm): PlannerForm {
  if (!raw) return base;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!parsed || typeof parsed !== 'object') return base;
  const days = Number(parsed.durationDays);
  const travelers = Number(parsed.travelerCount);
  return {
    ...base,
    mode: oneOf(parsed.mode, ['EV', 'PETROL'] as const) ?? base.mode,
    origin: storedPlace(parsed.origin, parsed.originDraft),
    destination: storedPlace(parsed.destination, parsed.destinationDraft),
    startDate: typeof parsed.startDate === 'string' && ISO_DATE.test(parsed.startDate) ? parsed.startDate : base.startDate,
    departureTime: typeof parsed.departureTime === 'string' && CLOCK_TIME.test(parsed.departureTime) ? parsed.departureTime : base.departureTime,
    durationDays: Number.isInteger(days) && days >= DURATION_LIMITS.min && days <= DURATION_LIMITS.max ? days : base.durationDays,
    travelerCount: Number.isInteger(travelers) && travelers >= TRAVELER_LIMITS.min && travelers <= TRAVELER_LIMITS.max ? travelers : base.travelerCount,
    groupType: oneOf(parsed.groupType, GROUP_TYPES) ?? base.groupType,
    budgetTier: oneOf(parsed.budgetTier, BUDGET_TIERS) ?? base.budgetTier,
    dietaryPreferences: listOf(parsed.dietaryPreferences, DIETARY_OPTIONS) ?? base.dietaryPreferences,
    interests: listOf(parsed.interests, INTEREST_OPTIONS) ?? base.interests,
  };
}

/**
 * The form for replanning a stored plan (GET /trips/intent/:id): the traveler's own earlier entries. The
 * battery level is left empty so the traveler can enter the current reading. Restore a garage vehicle only
 * when its saved ID is still present in the account. Otherwise, keep the original inputs as manual entries.
 */
export function formFromIntent(intent: TripIntentResponse['intent'], saved: readonly SavedVehicleOption[], base: PlannerForm): PlannerForm {
  const origin = selectPlace(intent.origin) ?? base.origin;
  const destination = selectPlace(intent.destination) ?? base.destination;
  const ev = intent.evParams;
  const match = ev?.savedVehicleId ? saved.find((v) => v.id === ev.savedVehicleId) : undefined;
  return {
    ...base,
    mode: intent.mode,
    origin,
    destination,
    startDate: intent.startDate,
    departureTime: intent.departureTime ?? '',
    durationDays: intent.durationDays,
    travelerCount: intent.travelerCount,
    groupType: intent.groupType,
    budgetTier: intent.budgetTier,
    dietaryPreferences: intent.dietaryPreferences,
    interests: intent.interests,
    vehicle: ev ? (match ? { kind: 'saved', vehicleId: match.id } : { kind: 'manual' }) : null,
    manualVehicleName: ev && !match ? ev.vehicleModel : '',
    manualCapacityKwh: ev && !match ? String(ev.batteryCapacityKwh) : '',
    startingSocPercent: '',
  };
}

export const PREFERENCE_LABELS: {
  group: Record<GroupType, string>;
  budget: Record<BudgetTier, string>;
  dietary: Record<DietaryPreference, string>;
  interest: Record<TripInterest, string>;
} = {
  group: { SOLO: 'Solo', COUPLE: 'Couple', FAMILY: 'Family', FRIENDS: 'Friends' },
  budget: { BUDGET: 'Budget', BALANCED: 'Balanced', LUXURY: 'Comfort' },
  dietary: { ANY: 'Anything', PURE_VEG: 'Vegetarian', LOCAL_FLAVORS: 'Local food', JAIN: 'Jain', HALAL: 'Halal', VEGAN: 'Vegan' },
  interest: { HERITAGE: 'Heritage', NATURE: 'Nature', FOOD: 'Food', BEACHES: 'Beaches', ADVENTURE: 'Adventure', SPIRITUAL: 'Spiritual' },
};
