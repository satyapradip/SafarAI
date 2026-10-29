import type { FleetBatteryStatusTier, FleetBatteryVehicleDto } from '@safarai/types';

/**
 * Fleet battery matrix display (R1-G2). A null figure is UNKNOWN (no battery log recorded it): it is shown as
 * "Unknown", never as a number, never crosses a numeric threshold and is a blank CSV cell.
 */

export const FLEET_UNKNOWN = 'Unknown';

/** Display highlight limits (the backend classifies with its own limits). */
const FAST_CHARGE_HIGHLIGHT_ABOVE = 35;
const TEMP_HIGHLIGHT_ABOVE_C = 35;

export const FLEET_TIER_FILTERS = ['ALL', 'ATTENTION_REQUIRED', 'MODERATE_DEGRADATION', 'OPTIMAL', 'UNKNOWN'] as const;
export type FleetTierFilter = (typeof FLEET_TIER_FILTERS)[number];

export function formatFleetValue(value: number | null, suffix: string): string {
  return value === null ? FLEET_UNKNOWN : `${value}${suffix}`;
}

export function tierLabel(tier: FleetBatteryStatusTier | FleetTierFilter): string {
  return tier.replace(/_/g, ' ');
}

/** SOH bar: neutral and empty when unknown; coloured by the known value otherwise. */
export function sohBar(soh: number | null): { className: string; width: string } {
  if (soh === null) return { className: 'bg-slate-300', width: '0%' };
  const className = soh >= 92 ? 'bg-emerald-500' : soh >= 85 ? 'bg-amber-500' : 'bg-rose-500';
  return { className, width: `${Math.max(0, Math.min(100, soh))}%` };
}

export const isFastChargeHigh = (ratio: number | null): boolean => ratio !== null && ratio > FAST_CHARGE_HIGHLIGHT_ABOVE;
export const isTempHigh = (tempC: number | null): boolean => tempC !== null && tempC > TEMP_HIGHLIGHT_ABOVE_C;

export function tierBadgeClass(tier: FleetBatteryStatusTier): string {
  switch (tier) {
    case 'OPTIMAL':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'MODERATE_DEGRADATION':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'ATTENTION_REQUIRED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

export function filterFleetVehicles(vehicles: FleetBatteryVehicleDto[], filter: FleetTierFilter): FleetBatteryVehicleDto[] {
  return filter === 'ALL' ? vehicles : vehicles.filter((v) => v.statusTier === filter);
}

/** A CSV text cell: quoted, quotes doubled, and a leading formula character neutralised. */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** A CSV number cell: blank when unknown (never "null"). */
function numberCell(value: number | null): string {
  return value === null ? '' : String(value);
}

export const FLEET_CSV_HEADER =
  'Vehicle ID,Make,Model,Year,Odometer (km),SOH (%),DCFC Ratio (%),Avg Temp (C),Thermal Alert,Status,Measured At';

export function fleetCsv(vehicles: FleetBatteryVehicleDto[]): string {
  const rows = vehicles.map((v) =>
    [
      textCell(v.vehicleId),
      textCell(v.make),
      textCell(v.model),
      numberCell(v.year),
      numberCell(v.odometerKm),
      numberCell(v.currentSohPercent),
      numberCell(v.fastChargeRatioPercent),
      numberCell(v.avgOperatingTempC),
      v.thermalStressAlert === null ? '' : v.thermalStressAlert ? 'YES' : 'NO',
      textCell(v.statusTier),
      v.measuredAt === null ? '' : textCell(v.measuredAt),
    ].join(',')
  );
  return [FLEET_CSV_HEADER, ...rows].join('\n');
}
