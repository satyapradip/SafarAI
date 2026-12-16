import { isValidLatLng, ROUGH_ROAD_FACTOR } from '@safarai/types';
import { geodesicDistanceMeters } from '../providers/routing/geo.js';

export function greatCircleKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
) {
  return geodesicDistanceMeters([a.longitude, a.latitude], [b.longitude, b.latitude]) / 1000;
}

const MIN_ESTIMATE_KM = 1;
/**
 * The rough road distance in whole km, or null when it cannot be estimated: an endpoint without valid
 * coordinates, or endpoints at the same place. There is no minimum distance (previously a 10 km floor).
 */
export function roughRoadDistanceKm(
  origin: { latitude: unknown; longitude: unknown } | null | undefined,
  destination: { latitude: unknown; longitude: unknown } | null | undefined
): number | null {
  if (!isValidLatLng(origin) || !isValidLatLng(destination)) return null;
  const km = greatCircleKm(origin, destination) * ROUGH_ROAD_FACTOR;
  return km < MIN_ESTIMATE_KM ? null : Math.round(km);
}

type DriveMode = 'EV' | 'PETROL';

/** User-supplied consumption and unit price applied to the planned route distance. */
export function estimateRouteCost(
  mode: DriveMode,
  km: number,
  consumption: string,
  unitPrice: string
) {
  const rate = Number(consumption);
  if (!Number.isFinite(km) || km <= 0 || !consumption.trim() || !Number.isFinite(rate) || rate <= 0)
    return null;
  const quantity = mode === 'EV' ? (km * rate) / 100 : km / rate;
  if (!Number.isFinite(quantity)) return null;
  const price = Number(unitPrice);
  const amount = quantity * price;
  const costInr =
    unitPrice.trim() && Number.isFinite(price) && price >= 0 && Number.isFinite(amount)
      ? amount
      : null;
  return { quantity, costInr };
}
