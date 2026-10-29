import type { ChargingSessionDto } from '@safarai/types';

/**
 * Charging slot holds (R1-G3, D4). A hold is a record in SafarAI's own database: no charging operator is
 * contacted, so it is never a charger reservation, and slot counts are SafarAI holds, never live charger
 * availability. A stored record whose origin cannot be established is described as unknown.
 */

export const SLOT_GRID_NOTE =
  'Counts show SafarAI slot holds only. They are not live charger availability, and a bay may be in use when you arrive.';

export const SIGN_IN_FOR_HOLD = 'Sign in to record a slot hold.';

export const NO_VEHICLE_FOR_HOLD =
  'A slot hold needs one of your saved vehicles, and your account has none. Adding a vehicle is not available in SafarAI yet, so a hold cannot be recorded.';

export const LOCAL_HOLD_BODY =
  'This hold is recorded in SafarAI only. It is not a reservation with the charging operator, and the charger may be in use when you arrive.';

export const UNKNOWN_HOLD_BODY =
  'The origin of this record is unknown. It has not been confirmed by a charging operator and must not be treated as a reservation.';

/** How a session record is described: only a hold this request recorded is called a local hold. */
export function describeSlotHold(session: Pick<ChargingSessionDto, 'holdKind' | 'operatorConfirmed'>): {
  title: string;
  body: string;
} {
  if (session.holdKind === 'LOCAL_HOLD' && session.operatorConfirmed === false) {
    return { title: 'Slot Hold Recorded', body: LOCAL_HOLD_BODY };
  }
  return { title: 'Charging Session Record', body: UNKNOWN_HOLD_BODY };
}

/** One 30-minute slot of the grid (GET /stations/:id/slots). null = the station's capacity is UNKNOWN. */
export interface SlotCell {
  startTime: string;
  endTime: string;
  bookedCount: number;
  availableCount: number | null;
  isAvailable: boolean | null;
}

/** The slot's label: SafarAI holds only; unknown capacity is "Capacity unknown", never "Full". */
export function slotCellLabel(slot: SlotCell): string {
  if (slot.isAvailable === null || slot.availableCount === null) return 'Capacity unknown';
  return slot.isAvailable ? `${slot.availableCount} without a hold` : 'No hold possible';
}

/** Only a slot known to have room can be chosen. */
export const isSlotSelectable = (slot: SlotCell): boolean => slot.isAvailable === true;
