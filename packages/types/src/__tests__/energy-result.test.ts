import { describe, it, expect } from 'vitest';
import { energyResultSchema, estimateSchema, energyInputsSchema } from '../index.js';
import { energyResult, prov } from './plan-fixtures.js';

describe('EnergyResult', () => {
  it('accepts a result whose inputs carry explicit sources', () => {
    const r = energyResultSchema.parse(energyResult());
    expect(r.inputs.usableCapacityKwh.source).toBe('VEHICLE_PROFILE');
    expect(r.inputs.startingSoc.source).toBe('USER_ENTERED');
  });

  it('rejects an input without a source', () => {
    const r = energyResult();
    expect(
      energyResultSchema.safeParse({ ...r, inputs: { ...r.inputs, usableCapacityKwh: { value: 38 } } }).success,
    ).toBe(false);
  });

  it('validates Estimate bounds', () => {
    expect(estimateSchema.safeParse({ value: 5, lower: 4, upper: 6 }).success).toBe(true);
    expect(estimateSchema.safeParse({ value: 5, lower: null, upper: null }).success).toBe(true);
    expect(estimateSchema.safeParse({ value: 5, lower: 6, upper: 7 }).success).toBe(false);
    expect(estimateSchema.safeParse({ value: 5, lower: 1, upper: 4 }).success).toBe(false);
    const r = energyResult();
    expect(energyResultSchema.safeParse({ ...r, arrivalSocPercent: { value: 120, lower: null, upper: null } }).success).toBe(
      false,
    );
  });

  it('represents unavailable elevation explicitly, and real elevation as a fact', () => {
    const r = energyResult();
    expect(energyResultSchema.parse(r).inputs.elevation.freshness).toBe('UNAVAILABLE');
    const withElevation = {
      ...r,
      inputs: {
        ...r.inputs,
        elevation: {
          freshness: 'FRESH',
          value: { totalGainMeters: 120, totalLossMeters: 80, minMeters: 900, maxMeters: 1010 },
          provenance: { ...prov('test-elevation'), sourceType: 'OPEN_DATA_API' },
        },
      },
    };
    expect(energyResultSchema.safeParse(withElevation).success).toBe(true);
  });

  it('records the assumptions actually used', () => {
    const r = energyResult();
    expect(energyResultSchema.parse(r).assumptions[0].code).toBe('ELEVATION_NOT_MODELLED');
    expect(
      energyResultSchema.safeParse({ ...r, assumptions: [{ code: 'not snake', description: 'x', value: null }] }).success,
    ).toBe(false);
  });

  it('models payload only when supplied; never from traveler count', () => {
    const r = energyResult();
    const supplied = { ...r.inputs, payload: { status: 'MODELLED', kg: 150, source: 'USER_ENTERED' } };
    expect(energyInputsSchema.safeParse(supplied).success).toBe(true);
    const estimated = { ...r.inputs, payload: { status: 'MODELLED', kg: 150, source: 'ESTIMATED_FROM_TRAVELERS' } };
    expect(energyInputsSchema.safeParse(estimated).success).toBe(false);
  });

  it('rejects missing vehicle facts', () => {
    const rest: Record<string, unknown> = { ...energyResult().inputs };
    delete rest.usableCapacityKwh;
    expect(energyInputsSchema.safeParse(rest).success).toBe(false);
    const noSoc: Record<string, unknown> = { ...energyResult().inputs };
    delete noSoc.startingSoc;
    expect(energyInputsSchema.safeParse(noSoc).success).toBe(false);
  });

  it('active HVAC needs a cabin temperature', () => {
    const r = energyResult();
    const hvac = (h: unknown) => energyInputsSchema.safeParse({ ...r.inputs, hvac: h }).success;
    expect(hvac({ status: 'MODELLED', active: true, targetCabinTempC: 22 })).toBe(true);
    expect(hvac({ status: 'MODELLED', active: true, targetCabinTempC: null })).toBe(false);
    expect(hvac({ status: 'MODELLED', active: false, targetCabinTempC: null })).toBe(true);
  });
});
