import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { FleetBatteryVehicleDto } from '@safarai/types';
import {
  FLEET_CSV_HEADER,
  FLEET_UNKNOWN,
  filterFleetVehicles,
  fleetCsv,
  formatFleetValue,
  isFastChargeHigh,
  isTempHigh,
  sohBar,
  tierBadgeClass,
} from './fleet-battery';

// R1-G2 (D2): unknown fleet battery figures are shown as unknown, never as numbers, never trip numeric
// thresholds and are blank CSV cells.

const vehicle = (o: Partial<FleetBatteryVehicleDto> = {}): FleetBatteryVehicleDto => ({
  vehicleId: 'v1',
  make: 'Tata',
  model: 'Nexon EV',
  year: 2024,
  odometerKm: 1200,
  currentSohPercent: 95,
  fastChargeRatioPercent: 20,
  avgOperatingTempC: 30,
  thermalStressAlert: false,
  statusTier: 'OPTIMAL',
  measuredAt: '2026-10-01T08:00:00.000Z',
  ...o,
});
const unknown = vehicle({
  vehicleId: 'v2',
  currentSohPercent: null,
  fastChargeRatioPercent: null,
  avgOperatingTempC: null,
  thermalStressAlert: null,
  statusTier: 'UNKNOWN',
  measuredAt: null,
});

describe('display helpers', () => {
  it('formats unknown as "Unknown", known with its unit', () => {
    expect(formatFleetValue(null, '%')).toBe(FLEET_UNKNOWN);
    expect(formatFleetValue(91.5, '%')).toBe('91.5%');
    expect(formatFleetValue(0, '°C')).toBe('0°C');
  });

  it('an unknown SOH bar is neutral and empty; a known one is coloured and clamped', () => {
    expect(sohBar(null)).toEqual({ className: 'bg-slate-300', width: '0%' });
    expect(sohBar(95)).toEqual({ className: 'bg-emerald-500', width: '95%' });
    expect(sohBar(88).className).toBe('bg-amber-500');
    expect(sohBar(70).className).toBe('bg-rose-500');
  });

  it('unknown values never trigger a warning highlight', () => {
    expect(isFastChargeHigh(null)).toBe(false);
    expect(isTempHigh(null)).toBe(false);
    expect(isFastChargeHigh(36)).toBe(true);
    expect(isTempHigh(36)).toBe(true);
  });

  it('UNKNOWN has its own neutral badge, not the healthy one', () => {
    expect(tierBadgeClass('UNKNOWN')).not.toBe(tierBadgeClass('OPTIMAL'));
    expect(tierBadgeClass('UNKNOWN')).toMatch(/slate/);
  });

  it('the UNKNOWN filter selects only unknown vehicles; OPTIMAL never includes them', () => {
    const rows = [vehicle(), unknown];
    expect(filterFleetVehicles(rows, 'UNKNOWN').map((v) => v.vehicleId)).toEqual(['v2']);
    expect(filterFleetVehicles(rows, 'OPTIMAL').map((v) => v.vehicleId)).toEqual(['v1']);
    expect(filterFleetVehicles(rows, 'ALL')).toHaveLength(2);
  });
});

describe('fleetCsv', () => {
  it('exports every vehicle in a large fleet in the supplied order', () => {
    const vehicles = Array.from({ length: 1000 }, (_, i) => vehicle({ vehicleId: 'vehicle-' + i }));
    const rows = fleetCsv(vehicles).split('\n').slice(1);
    expect(rows.map(row => row.split(',')[0])).toEqual(vehicles.map(v => '"' + v.vehicleId + '"'));
  });

  it('unknown figures are blank cells, never "null"', () => {
    const csv = fleetCsv([vehicle(), unknown]);
    const [header, known, blank] = csv.split('\n');

    expect(header).toBe(FLEET_CSV_HEADER);
    expect(known).toBe('"v1","Tata","Nexon EV",2024,1200,95,20,30,NO,"OPTIMAL","2026-10-01T08:00:00.000Z"');
    expect(blank).toBe('"v2","Tata","Nexon EV",2024,1200,,,,,"UNKNOWN",');
    expect(csv).not.toMatch(/null|undefined|NaN/);
  });

  it('a known alert is YES', () => {
    expect(fleetCsv([vehicle({ thermalStressAlert: true, statusTier: 'ATTENTION_REQUIRED' })])).toMatch(/,YES,"ATTENTION_REQUIRED",/);
  });

  it('text cells escape quotes and neutralise spreadsheet formulas', () => {
    const csv = fleetCsv([vehicle({ make: '=HYPERLINK("x")', model: 'Say "EV"' })]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"Say ""EV"""');
  });
});

describe('source guard: fleet battery page (R1-G2)', () => {
  const page = readFileSync(fileURLToPath(new URL('../app/(dashboard)/fleet/battery/page.tsx', import.meta.url)), 'utf8');

  it('has no invented tiles, demo fleet id or inline duplicate contract', () => {
    expect(page).not.toMatch(/9\.2 \/ 10|100% Telemetry Online|12\.4%|AC shift|Optimal Longevity/);
    expect(page).not.toMatch(/00000000-0000-0000-0000-000000000001/);
    expect(page).not.toMatch(/interface FleetBatteryData/);
    expect(page).toMatch(/FleetBatteryMatrixDto/);
  });

  it('loads only the signed-in manager\'s own fleet', () => {
    expect(page).toMatch(/user\?\.fleetId/);
    expect(page).toMatch(/\/battery\/fleet\/\$\{encodeURIComponent\(userFleetId\)\}/);
  });

  it('renders numbers only through the null-safe helpers', () => {
    expect(page).not.toMatch(/\{v\.currentSohPercent\}%|\{v\.avgOperatingTempC\}°C|fastChargeRatioPercent > 35|avgOperatingTempC > 35/);
    expect(page).toMatch(/fleetCsv\(fleetData\.vehicles\)/);
  });
});
