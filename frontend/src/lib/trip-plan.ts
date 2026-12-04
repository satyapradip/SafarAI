import type { ConnectorType, RoutePlanRequest, TripIntentResponse } from '@safarai/types';
import { CONNECTOR_TYPES } from '@safarai/types';
import { ApiError } from './api-client';

/**
 * Trip plan inputs and results (DEC-065). A planned journey is a trip-intent session (POST /trips/intent,
 * kept 24 h by the backend) plus the trip conditions that `POST /routes/plan` requires but the intent does
 * not carry. Conditions are typed by the traveler, never assumed: outside temperature, air conditioning, load,
 * optionally connectors, consumption and arrival reserve. They travel in the results URL (so a link reproduces
 * the plan) and are kept per session on this device.
 */

export interface TripConditions {
  /** Outside temperature, °C (-30..60). */
  ambientTemperatureC: number;
  hvacActive: boolean;
  /** Cabin temperature with air conditioning on, °C (16..30); null when off. */
  targetCabinTempC: number | null;
  /** Passengers and luggage, kg (0..1000). */
  payloadKg: number;
  /** Connectors the vehicle supports, as stated; empty = unknown (compatibility stays UNKNOWN). */
  supportedConnectors: ConnectorType[];
  /** Energy use, kWh per km; null = the backend's labelled planning estimate. */
  consumptionKwhPerKm: number | null;
  /** Minimum arrival battery level, % (5..30); null = the system default. */
  reservePercent: number | null;
}

export const CONDITION_LIMITS = {
  ambientTemperatureC: { min: -30, max: 60 },
  targetCabinTempC: { min: 16, max: 30 },
  payloadKg: { min: 0, max: 1000 },
  reservePercent: { min: 5, max: 30 },
  /** Typed per 100 km in the form (familiar unit); sent per km. */
  consumptionKwhPer100Km: { min: 5, max: 60 },
} as const;

/** The form's raw values (strings as typed; null hvac = not chosen yet). */
export interface ConditionsDraft {
  ambientTemperatureC: string;
  hvacActive: boolean | null;
  targetCabinTempC: string;
  payloadKg: string;
  supportedConnectors: ConnectorType[];
  consumptionKwhPer100Km: string;
  reservePercent: string;
}

export const EMPTY_CONDITIONS_DRAFT: ConditionsDraft = {
  ambientTemperatureC: '',
  hvacActive: null,
  targetCabinTempC: '',
  payloadKg: '',
  supportedConnectors: [],
  consumptionKwhPer100Km: '',
  reservePercent: '',
};

export type ConditionField = 'ambientTemperatureC' | 'hvacActive' | 'targetCabinTempC' | 'payloadKg' | 'consumptionKwhPer100Km' | 'reservePercent';

const numberIn = (raw: string, min: number, max: number): number | null => {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Validates the typed conditions. Every required value must be entered; nothing is defaulted. */
export function parseConditions(
  draft: ConditionsDraft
): { ok: true; conditions: TripConditions } | { ok: false; errors: Partial<Record<ConditionField, string>> } {
  const L = CONDITION_LIMITS;
  const errors: Partial<Record<ConditionField, string>> = {};
  const ambient = numberIn(draft.ambientTemperatureC, L.ambientTemperatureC.min, L.ambientTemperatureC.max);
  if (ambient === null) errors.ambientTemperatureC = `Enter the outside temperature (${L.ambientTemperatureC.min} to ${L.ambientTemperatureC.max} °C).`;
  if (draft.hvacActive === null) errors.hvacActive = 'Choose whether the air conditioning will be on.';
  const cabin = numberIn(draft.targetCabinTempC, L.targetCabinTempC.min, L.targetCabinTempC.max);
  if (draft.hvacActive === true && cabin === null) errors.targetCabinTempC = `Enter the cabin temperature (${L.targetCabinTempC.min} to ${L.targetCabinTempC.max} °C).`;
  const payload = numberIn(draft.payloadKg, L.payloadKg.min, L.payloadKg.max);
  if (payload === null) errors.payloadKg = `Enter the passengers and luggage weight (${L.payloadKg.min} to ${L.payloadKg.max} kg).`;
  const consumptionTyped = draft.consumptionKwhPer100Km.trim() !== '';
  const consumption = numberIn(draft.consumptionKwhPer100Km, L.consumptionKwhPer100Km.min, L.consumptionKwhPer100Km.max);
  if (consumptionTyped && consumption === null) {
    errors.consumptionKwhPer100Km = `Enter ${L.consumptionKwhPer100Km.min} to ${L.consumptionKwhPer100Km.max} kWh per 100 km, or leave it empty.`;
  }
  const reserveTyped = draft.reservePercent.trim() !== '';
  const reserve = numberIn(draft.reservePercent, L.reservePercent.min, L.reservePercent.max);
  if (reserveTyped && reserve === null) errors.reservePercent = `Enter ${L.reservePercent.min} to ${L.reservePercent.max} %, or leave it empty.`;

  if (Object.keys(errors).length > 0 || ambient === null || payload === null || draft.hvacActive === null) return { ok: false, errors };
  return {
    ok: true,
    conditions: {
      ambientTemperatureC: ambient,
      hvacActive: draft.hvacActive,
      targetCabinTempC: draft.hvacActive ? cabin : null,
      payloadKg: payload,
      supportedConnectors: [...new Set(draft.supportedConnectors)],
      consumptionKwhPerKm: consumption === null ? null : Math.round((consumption / 100) * 10000) / 10000,
      reservePercent: reserve,
    },
  };
}

/** The draft that reproduces stored conditions (for editing a plan). */
export function conditionsToDraft(c: TripConditions): ConditionsDraft {
  return {
    ambientTemperatureC: String(c.ambientTemperatureC),
    hvacActive: c.hvacActive,
    targetCabinTempC: c.targetCabinTempC === null ? '' : String(c.targetCabinTempC),
    payloadKg: String(c.payloadKg),
    supportedConnectors: [...c.supportedConnectors],
    consumptionKwhPer100Km: c.consumptionKwhPerKm === null ? '' : String(Math.round(c.consumptionKwhPerKm * 1000) / 10),
    reservePercent: c.reservePercent === null ? '' : String(c.reservePercent),
  };
}

// ---------- URL encoding: t (°C), ac (cabin °C or "off"), kg, c (connectors), e (kWh/km), r (reserve %) ----------

export function conditionsToParams(c: TripConditions): URLSearchParams {
  const p = new URLSearchParams();
  p.set('t', String(c.ambientTemperatureC));
  p.set('ac', c.hvacActive && c.targetCabinTempC !== null ? String(c.targetCabinTempC) : 'off');
  p.set('kg', String(c.payloadKg));
  if (c.supportedConnectors.length > 0) p.set('c', c.supportedConnectors.join(','));
  if (c.consumptionKwhPerKm !== null) p.set('e', String(c.consumptionKwhPerKm));
  if (c.reservePercent !== null) p.set('r', String(c.reservePercent));
  return p;
}

const CONNECTOR_SET: ReadonlySet<string> = new Set(CONNECTOR_TYPES);

/** Conditions from a results URL; null unless every required value is present and valid. */
export function conditionsFromParams(params: { get(name: string): string | null }): TripConditions | null {
  const L = CONDITION_LIMITS;
  const ambient = numberIn(params.get('t') ?? '', L.ambientTemperatureC.min, L.ambientTemperatureC.max);
  const ac = params.get('ac');
  const payload = numberIn(params.get('kg') ?? '', L.payloadKg.min, L.payloadKg.max);
  if (ambient === null || payload === null || ac === null) return null;
  const hvacActive = ac !== 'off';
  const cabin = hvacActive ? numberIn(ac, L.targetCabinTempC.min, L.targetCabinTempC.max) : null;
  if (hvacActive && cabin === null) return null;
  const rawConnectors = (params.get('c') ?? '').split(',').filter(Boolean);
  if (rawConnectors.some((c) => !CONNECTOR_SET.has(c))) return null;
  const e = params.get('e');
  const consumption = e === null ? null : numberIn(e, L.consumptionKwhPer100Km.min / 100, L.consumptionKwhPer100Km.max / 100);
  if (e !== null && consumption === null) return null;
  const r = params.get('r');
  const reserve = r === null ? null : numberIn(r, L.reservePercent.min, L.reservePercent.max);
  if (r !== null && reserve === null) return null;
  return {
    ambientTemperatureC: ambient,
    hvacActive,
    targetCabinTempC: cabin,
    payloadKg: payload,
    supportedConnectors: [...new Set(rawConnectors)] as ConnectorType[],
    consumptionKwhPerKm: consumption,
    reservePercent: reserve,
  };
}

/** The results page of a planned trip, with its conditions when known. */
export function tripResultsHref(sessionId: string, conditions: TripConditions | null): string {
  const base = `/trips/${encodeURIComponent(sessionId)}`;
  if (!conditions) return base;
  return `${base}?${conditionsToParams(conditions).toString()}`;
}

/** The planner, loaded with a stored plan for editing or replanning. */
export function editPlanHref(sessionId: string): string {
  return `/trips/plan?session=${encodeURIComponent(sessionId)}`;
}

// ---------- Per-session storage on this device (bounded) ----------

export const CONDITIONS_STORAGE_KEY = 'safarai_trip_conditions_v1';
const MAX_STORED_CONDITIONS = 10;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function saveTripConditions(storage: StorageLike, sessionId: string, conditions: TripConditions): void {
  let entries: Array<[string, string]> = [];
  try {
    const parsed = JSON.parse(storage.getItem(CONDITIONS_STORAGE_KEY) ?? '[]');
    if (Array.isArray(parsed)) entries = parsed.filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string');
  } catch {
    entries = [];
  }
  entries = entries.filter(([id]) => id !== sessionId);
  entries.push([sessionId, conditionsToParams(conditions).toString()]);
  storage.setItem(CONDITIONS_STORAGE_KEY, JSON.stringify(entries.slice(-MAX_STORED_CONDITIONS)));
}

export function loadTripConditions(storage: Pick<Storage, 'getItem'>, sessionId: string): TripConditions | null {
  try {
    const parsed = JSON.parse(storage.getItem(CONDITIONS_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return null;
    const entry = parsed.find((e) => Array.isArray(e) && e[0] === sessionId);
    return entry && typeof entry[1] === 'string' ? conditionsFromParams(new URLSearchParams(entry[1])) : null;
  } catch {
    return null;
  }
}

// ---------- Requests built from the stored intent ----------

/** Intent session ids as the backend issues them: `intent_` + a UUID. Anything else is not a trip plan. */
const INTENT_ID = /^intent_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTripPlanId(id: string | null | undefined): id is string {
  return typeof id === 'string' && INTENT_ID.test(id);
}

/**
 * `POST /routes/plan` for an EV intent: vehicle facts from the intent (as the traveler entered them), trip
 * conditions as typed. Null for a non-EV intent or an EV intent without its facts — nothing is filled in.
 */
export function routePlanRequest(intent: TripIntentResponse['intent'], conditions: TripConditions): RoutePlanRequest | null {
  const ev = intent.evParams;
  if (intent.mode !== 'EV' || !ev) return null;
  return {
    origin: { latitude: intent.origin.latitude, longitude: intent.origin.longitude, name: intent.origin.name },
    destination: { latitude: intent.destination.latitude, longitude: intent.destination.longitude, name: intent.destination.name },
    currentSocPercent: ev.startingSocPercent,
    batteryCapacityKwh: ev.batteryCapacityKwh,
    ...(conditions.consumptionKwhPerKm !== null ? { baseConsumptionKwhKm: conditions.consumptionKwhPerKm } : {}),
    ...(conditions.supportedConnectors.length > 0 ? { supportedConnectors: conditions.supportedConnectors } : {}),
    ambientTemperatureC: conditions.ambientTemperatureC,
    hvacActive: conditions.hvacActive,
    ...(conditions.hvacActive && conditions.targetCabinTempC !== null ? { targetCabinTempC: conditions.targetCabinTempC } : {}),
    payloadKg: conditions.payloadKg,
    ...(conditions.reservePercent !== null ? { safetyMarginPercent: conditions.reservePercent } : {}),
  };
}

/** `POST /routes/calculate` for any intent: the provider route only (with its provenance). */
export function routeCalculateRequest(intent: TripIntentResponse['intent']): {
  origin: { name: string; latitude: number; longitude: number };
  destination: { name: string; latitude: number; longitude: number };
} {
  return {
    origin: { name: intent.origin.name, latitude: intent.origin.latitude, longitude: intent.origin.longitude },
    destination: { name: intent.destination.name, latitude: intent.destination.latitude, longitude: intent.destination.longitude },
  };
}

/** Plain-language message for a failed route request, keyed by the backend's canonical route codes. */
export function routeFailureMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : null;
  switch (code) {
    case 'NO_ROUTE_FOUND':
      return 'No drivable route exists between these places. Check the start and destination.';
    case 'ROUTE_PROVIDER_UNAVAILABLE':
      return 'The routing service is temporarily unavailable. Try again shortly.';
    case 'INVALID_PROVIDER_RESPONSE':
      return 'The routing service returned an unusable route, so none is shown. Try again.';
    case 'PROVIDER_NOT_CONFIGURED':
      return 'Route planning is not available on this server: no routing provider is configured.';
    case 'NETWORK_ERROR':
      return error instanceof Error ? error.message : 'SafarAI could not be reached.';
    default:
      return error instanceof Error && error.message ? error.message : 'The route could not be calculated.';
  }
}

/** Display names for the canonical connector types. */
export const CONNECTOR_LABELS: Readonly<Record<ConnectorType, string>> = {
  CCS2: 'CCS2',
  TYPE2: 'Type 2',
  CHADEMO: 'CHAdeMO',
  AC_TYPE1: 'Type 1',
  GB_T: 'GB/T',
};
