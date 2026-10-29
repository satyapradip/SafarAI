import type { EvParams } from '@safarai/types';

/**
 * EV planning inputs (R1-G5, D5). A real trip never plans on an assumed vehicle: the starting battery level
 * (SOC) is always entered for the trip, the battery capacity comes from an explicit choice (a preset the
 * traveler selects, their own saved vehicle, or a typed value), and no vehicle id is ever invented.
 */

export const EV_FACTS_REQUIRED =
  'EV energy and charging-stop planning needs your battery capacity and current battery level. Nothing has been planned.';

export const SOC_REQUIRED = 'Enter your current battery level (%) to plan this trip.';

/** The wizard's EV step before the traveler has chosen anything: no preset, no SOC. */
export interface EvParamsDraft {
  vehicleModel: string | null;
  batteryCapacityKwh: number | null;
  startingSocPercent: number | null;
  targetArrivalSocPercent: number;
  acComfortLevel: EvParams['acComfortLevel'];
}

export const emptyEvDraft = (): EvParamsDraft => ({
  vehicleModel: null,
  batteryCapacityKwh: null,
  startingSocPercent: null,
  targetArrivalSocPercent: 15,
  acComfortLevel: 'NORMAL',
});

/** A typed percentage, or null when empty / not a number / out of 0..100. */
export function parseSocInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** A typed positive number (capacity, consumption), or null. */
export function parsePositiveInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function missingEvFacts(draft: EvParamsDraft): Array<'vehicle' | 'startingSocPercent'> {
  return [
    ...(draft.vehicleModel === null || draft.batteryCapacityKwh === null ? (['vehicle'] as const) : []),
    ...(draft.startingSocPercent === null ? (['startingSocPercent'] as const) : []),
  ];
}

/** The intent's EV parameters, only when every fact was explicitly chosen; otherwise null. */
export function toEvParams(draft: EvParamsDraft): EvParams | null {
  if (draft.vehicleModel === null || draft.batteryCapacityKwh === null || draft.startingSocPercent === null) return null;
  return {
    vehicleModel: draft.vehicleModel,
    batteryCapacityKwh: draft.batteryCapacityKwh,
    startingSocPercent: draft.startingSocPercent,
    targetArrivalSocPercent: draft.targetArrivalSocPercent,
    acComfortLevel: draft.acComfortLevel,
  };
}

/** The route planner's vehicle fields (POST /routes/plan), or what is missing. Never a default. */
export function plannerVehicleFields(input: {
  /** One of the signed-in traveler's own vehicles (from GET /vehicles), or null for typed facts. */
  savedVehicleId: string | null;
  /** Capacity from the trip intent (entered in the wizard), when present. */
  intentCapacityKwh: number | null;
  typedCapacityKwh: number | null;
  typedConsumptionKwhKm: number | null;
  startingSocPercent: number | null;
}):
  | { ok: true; fields: { vehicleId?: string; batteryCapacityKwh?: number; baseConsumptionKwhKm?: number; currentSocPercent: number } }
  | { ok: false; missing: Array<'batteryCapacityKwh' | 'currentSocPercent'> } {
  const capacity = input.intentCapacityKwh ?? input.typedCapacityKwh;
  const missing: Array<'batteryCapacityKwh' | 'currentSocPercent'> = [
    ...(input.savedVehicleId === null && capacity === null ? (['batteryCapacityKwh'] as const) : []),
    ...(input.startingSocPercent === null ? (['currentSocPercent'] as const) : []),
  ];
  if (missing.length > 0 || input.startingSocPercent === null) return { ok: false, missing };
  return {
    ok: true,
    fields: {
      ...(input.savedVehicleId !== null ? { vehicleId: input.savedVehicleId } : {}),
      ...(capacity !== null ? { batteryCapacityKwh: capacity } : {}),
      ...(input.typedConsumptionKwhKm !== null ? { baseConsumptionKwhKm: input.typedConsumptionKwhKm } : {}),
      currentSocPercent: input.startingSocPercent,
    },
  };
}
