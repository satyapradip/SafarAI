import { deriveChargingUiState, type ChargingUiState } from '../plan/charging-ui-state.js';
import { itineraryChargingNoticeIssues } from './charging-notice.js';
import type { TripItineraryResponse } from './index.js';

/**
 * Itinerary charging display (B6, DEC-055): how an itinerary page reads its charging state. The
 * deterministic charging notice decides whether the energy inputs behind the result are confirmed;
 * the state itself is B5's `deriveChargingUiState` over the canonical charging section, unchanged.
 * Nothing here reads narrative text, charger names, amenities, map labels or legacy charging fields.
 */

/**
 * The charging parts of an itinerary response. Fields may be missing on an older (cached) response:
 * a missing or inconsistent notice is never read as confirmed.
 */
export type ItineraryChargingFields = Partial<
  Pick<TripItineraryResponse, 'chargingNotice' | 'charging' | 'energyAssessment' | 'planningPolicy'>
>;

/**
 * Whether the itinerary's vehicle and energy inputs are confirmed: only when its charging notice says
 * so AND the notice is exactly the projection of the itinerary's own charging result. Fails closed.
 */
export function itineraryVehicleInputsConfirmed(itinerary: ItineraryChargingFields): boolean {
  const { chargingNotice, charging, energyAssessment } = itinerary;
  if (chargingNotice?.vehicleInputsConfirmed !== true || charging == null || energyAssessment === undefined) return false;
  return itineraryChargingNoticeIssues(chargingNotice, { charging, energyAssessment }).length === 0;
}

/** The itinerary's charging UI state: B5's derivation, with the notice deciding input confirmation. */
export function itineraryChargingUiState(itinerary: ItineraryChargingFields): ChargingUiState {
  return deriveChargingUiState({
    charging: itinerary.charging,
    energyAssessment: itinerary.energyAssessment,
    planningPolicy: itinerary.planningPolicy,
    vehicleInputsConfirmed: itineraryVehicleInputsConfirmed(itinerary),
  });
}

/**
 * The days as an itinerary page shows them. Without confirmed vehicle inputs no CHARGING_STOP item is
 * shown (DEC-054 Option A), whatever the response contains; the charging card speaks for charging.
 */
export function itineraryDaysForDisplay<T extends ItineraryChargingFields & Pick<TripItineraryResponse, 'days'>>(
  itinerary: T
): T['days'] {
  if (itineraryVehicleInputsConfirmed(itinerary)) return itinerary.days;
  return itinerary.days.map((day) => ({ ...day, items: day.items.filter((item) => item.type !== 'CHARGING_STOP') }));
}
