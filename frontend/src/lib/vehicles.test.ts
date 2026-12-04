import { describe, expect, it } from 'vitest';
import type { VehicleDto } from '@safarai/types';
import { formatCapacityKwh, UNVERIFIED_VEHICLE_FIELDS, vehicleProfile, vehicleProfiles } from './vehicles';

const base: VehicleDto = {
  id: 'v-1',
  userId: 'u-1',
  make: 'QA-Fixture',
  model: 'Test EV',
  year: 2024,
  batteryCapacityKwh: 30.2,
  usableCapacityKwh: 0,
  currentSocPercent: 80,
  preferredConnector: 'CCS2',
  baseConsumptionKwhKm: 0.15,
  odometerKm: 0,
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
} as VehicleDto;

describe('vehicle profile (only verified fields)', () => {
  it('keeps make, model, year, rated capacity and the added date', () => {
    const p = vehicleProfile(base);
    expect(p).toMatchObject({ id: 'v-1', title: 'QA-Fixture Test EV', year: 2024, ratedCapacityKwh: 30.2, addedAt: base.createdAt });
  });

  it('never exposes defaulted values: SOC, connector, consumption, usable capacity and odometer are listed as unverified', () => {
    const p = vehicleProfile(base);
    const serialized = JSON.stringify(p);
    expect(serialized).not.toContain('80');
    expect(serialized).not.toContain('CCS2');
    expect(serialized).not.toContain('0.15');
    expect(p.unverifiedFields).toEqual(UNVERIFIED_VEHICLE_FIELDS.map((f) => f.label));
    expect(p.unverifiedFields).toContain('Current charge level');
  });

  it('a missing or invalid capacity or year becomes null (not recorded), never zero', () => {
    const p = vehicleProfile({ ...base, batteryCapacityKwh: 0, year: Number.NaN });
    expect(p.ratedCapacityKwh).toBeNull();
    expect(p.year).toBeNull();
  });

  it('an unparseable added date is null', () => {
    expect(vehicleProfile({ ...base, createdAt: 'not a date' }).addedAt).toBeNull();
  });

  it('lists vehicles oldest first and tolerates a missing list', () => {
    const newer = { ...base, id: 'v-2', createdAt: '2026-11-02T10:00:00.000Z' };
    expect(vehicleProfiles([newer, base]).map((v) => v.id)).toEqual(['v-1', 'v-2']);
    expect(vehicleProfiles(undefined)).toEqual([]);
  });

  it('formats capacity without trailing zeros', () => {
    expect(formatCapacityKwh(30.2)).toBe('30.2 kWh');
    expect(formatCapacityKwh(40)).toBe('40 kWh');
  });
});
