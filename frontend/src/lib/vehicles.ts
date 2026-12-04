import type { VehicleDto } from '@safarai/types';
import { summarizeVehicle, type VehicleSummary } from './dashboard';

/**
 * Vehicles on the account (DOCS/PAGES.md §5.5, managed under /profile; DEC-069). Read only: the backend has
 * `GET /vehicles` and `GET /vehicles/:id`, and no create, update or delete endpoint, so nothing here edits.
 *
 * Verified fields are the ones the database requires without a default: make, model, year and rated battery
 * capacity, plus when the record was added. The other stored properties have schema defaults (usable capacity
 * 0, charge level 80 %, CCS2, 0.150 kWh/km, odometer 0; `schema.prisma` `Vehicle`, DEC-050) that cannot be told
 * apart from an entered value, so their values are never shown: they are listed as "not verified" instead,
 * which is different from zero and from "not recorded".
 */

export const VEHICLES_EMPTY_TITLE = 'No vehicle on your account';
export const VEHICLES_EMPTY_BODY =
  'Vehicles cannot be added or edited in SafarAI yet. When you plan a trip you can enter the vehicle details for that trip.';
export const VEHICLES_READ_ONLY_NOTE =
  'Vehicle details are read only for now: SafarAI has no way yet to add, edit or remove a vehicle.';

/** Stored properties whose values are never shown, with the reason shown in their place. */
export const UNVERIFIED_VEHICLE_FIELDS: readonly { key: keyof VehicleDto; label: string }[] = [
  { key: 'usableCapacityKwh', label: 'Usable battery capacity' },
  { key: 'preferredConnector', label: 'Charging connector' },
  { key: 'baseConsumptionKwhKm', label: 'Energy consumption' },
  { key: 'currentSocPercent', label: 'Current charge level' },
  { key: 'odometerKm', label: 'Odometer' },
];

export const UNVERIFIED_FIELD_REASON =
  'The stored values may be system defaults rather than your vehicle’s, so they are not shown.';

export interface VehicleProfile extends VehicleSummary {
  /** ISO time the vehicle was added to the account; null when unparseable. */
  addedAt: string | null;
  /** Labels of the stored properties that are not shown (see the module note). */
  unverifiedFields: string[];
}

export function vehicleProfile(
  vehicle: Pick<VehicleDto, 'id' | 'make' | 'model' | 'year' | 'batteryCapacityKwh' | 'createdAt'>
): VehicleProfile {
  const added = typeof vehicle.createdAt === 'string' && Number.isFinite(Date.parse(vehicle.createdAt)) ? vehicle.createdAt : null;
  return {
    ...summarizeVehicle(vehicle),
    addedAt: added,
    unverifiedFields: UNVERIFIED_VEHICLE_FIELDS.map((field) => field.label),
  };
}

/** Oldest first, the order the backend uses for the "primary" vehicle (`GET /battery/my`). */
export function vehicleProfiles(vehicles: readonly VehicleDto[] | null | undefined): VehicleProfile[] {
  return [...(vehicles ?? [])]
    .sort((a, b) => (Date.parse(a.createdAt ?? '') || 0) - (Date.parse(b.createdAt ?? '') || 0))
    .map(vehicleProfile);
}

/** "40.5 kWh"; up to two decimals as stored, trailing zeros dropped. */
export function formatCapacityKwh(kwh: number): string {
  return `${Number(kwh.toFixed(2)).toLocaleString('en-IN')} kWh`;
}
