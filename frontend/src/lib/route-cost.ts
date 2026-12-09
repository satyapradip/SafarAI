type DriveMode = 'EV' | 'PETROL';

/** User-supplied consumption and unit price applied to the planned route distance. */
export function estimateRouteCost(mode: DriveMode, km: number, consumption: string, unitPrice: string) {
  const rate = Number(consumption);
  if (!Number.isFinite(km) || km <= 0 || !consumption.trim() || !Number.isFinite(rate) || rate <= 0) return null;
  const quantity = mode === 'EV' ? km * rate / 100 : km / rate;
  if (!Number.isFinite(quantity)) return null;
  const price = Number(unitPrice);
  const amount = quantity * price;
  const costInr = unitPrice.trim() && Number.isFinite(price) && price >= 0 && Number.isFinite(amount) ? amount : null;
  return { quantity, costInr };
}
