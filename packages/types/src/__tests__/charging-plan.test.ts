import { describe, it, expect } from 'vitest';
import {
  ISO_4217_CURRENCY_CODES,
  chargingPlanSchema,
  chargingStopSchema,
  chargingCandidateSchema,
  currencyCodeSchema,
} from '../index.js';
import {
  availabilityUnknown,
  chargingCandidate,
  chargingStop,
  knownCompat,
  prov,
  rejected,
  stopsPlanned,
  unknownCompat,
} from './plan-fixtures.js';

describe('ChargingPlan', () => {
  it('plans compatible stops when vehicle compatibility is known', () => {
    const plan = chargingPlanSchema.parse(stopsPlanned());
    expect(plan.outcome).toBe('STOPS_PLANNED');
    if (plan.outcome !== 'STOPS_PLANNED') return;
    expect(plan.stops[0].compatibility).toBe('COMPATIBLE');
  });

  it('lists candidates labelled compatibility UNKNOWN when vehicle connectors are unknown', () => {
    const plan = chargingPlanSchema.parse({
      outcome: 'COMPATIBILITY_UNKNOWN',
      vehicleCompatibility: unknownCompat(),
      candidates: [chargingCandidate(1)],
      rejected: rejected(),
    });
    expect(plan.outcome).toBe('COMPATIBILITY_UNKNOWN');
    if (plan.outcome !== 'COMPATIBILITY_UNKNOWN') return;
    expect(plan.candidates[0].compatibility).toBe('UNKNOWN');
  });

  it('never recommends stops without known compatibility', () => {
    expect(
      chargingPlanSchema.safeParse({ ...stopsPlanned(), vehicleCompatibility: unknownCompat() }).success,
    ).toBe(false);
    expect(
      chargingPlanSchema.safeParse({
        outcome: 'COMPATIBILITY_UNKNOWN',
        vehicleCompatibility: unknownCompat(),
        candidates: [],
        stops: [chargingStop(1)],
        rejected: rejected(),
      }).success,
    ).toBe(false);
  });

  it('only accepts stops whose connector the vehicle supports', () => {
    const plan = stopsPlanned();
    const typeTwoOnly = { ...knownCompat(), supportedConnectors: ['TYPE2' as const] };
    expect(chargingPlanSchema.safeParse({ ...plan, vehicleCompatibility: typeTwoOnly }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), compatibility: 'UNKNOWN' }).success).toBe(false);
  });

  it('has no CCS2 default: a stop must name its connector, and compatibility is never implied', () => {
    const noConnector: Record<string, unknown> = { ...chargingStop(1) };
    delete noConnector.connectorType;
    expect(chargingStopSchema.safeParse(noConnector).success).toBe(false);
    expect(chargingPlanSchema.safeParse({ ...stopsPlanned(), vehicleCompatibility: { status: 'KNOWN', supportedConnectors: [], source: 'VEHICLE_PROFILE' } }).success).toBe(false);
  });

  it('never falls back to the first station connector: candidates carry no selected connector', () => {
    expect(chargingCandidateSchema.safeParse({ ...chargingCandidate(1), connectorType: 'TYPE2' }).success).toBe(false);
    // A stop connector must be one the station actually reports.
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), connectorType: 'CHADEMO' }).success).toBe(false);
  });

  it('keeps an unknown tariff unknown: no cost without a tariff, never 0', () => {
    const stop = chargingStop(1);
    expect(chargingStopSchema.parse(stop).estimatedCost).toBeNull();
    expect(
      chargingStopSchema.safeParse({ ...stop, estimatedCost: { amount: { value: 0, lower: null, upper: null }, currency: 'INR' } })
        .success,
    ).toBe(false);
    expect(
      chargingStopSchema.safeParse({
        ...stop,
        tariff: { perKwh: 18, currency: 'INR' },
        estimatedCost: { amount: { value: 200, lower: 180, upper: 240 }, currency: 'INR' },
      }).success,
    ).toBe(true);
  });

  it('money always carries an explicit ISO 4217 currency; none is assumed', () => {
    const stop = chargingStop(1);
    const amount = { value: 200, lower: null, upper: null };
    // A bare number, or a tariff/cost without currency, is rejected.
    expect(chargingStopSchema.safeParse({ ...stop, tariff: 18 }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...stop, tariff: { perKwh: 18 } }).success).toBe(false);
    expect(
      chargingStopSchema.safeParse({ ...stop, tariff: { perKwh: 18, currency: 'INR' }, estimatedCost: { amount } }).success,
    ).toBe(false);
    for (const currency of ['inr', 'RUPEE', '₹', '', 'ABC', 'XXX']) {
      expect(chargingStopSchema.safeParse({ ...stop, tariff: { perKwh: 18, currency } }).success, currency).toBe(false);
      expect(
        chargingStopSchema.safeParse({ ...stop, tariff: { perKwh: 18, currency: 'INR' }, estimatedCost: { amount, currency } })
          .success,
        currency,
      ).toBe(false);
    }
    // Cost and tariff must be in the same currency.
    expect(
      chargingStopSchema.safeParse({
        ...stop,
        tariff: { perKwh: 18, currency: 'INR' },
        estimatedCost: { amount, currency: 'USD' },
      }).success,
    ).toBe(false);
  });

  it('keeps unknown availability and booking capability as UNKNOWN', () => {
    const stop = chargingStopSchema.parse(chargingStop(1));
    expect(stop.availability.state).toBe('UNKNOWN');
    expect(stop.bookingCapability).toBe('UNKNOWN');
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), bookingCapability: 'GUARANTEED' }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), bookingCapability: 'RESERVATION' }).success).toBe(true);
  });

  it('orders stops along the route with sequence 1..n', () => {
    const plan = stopsPlanned();
    const two = { ...plan, stops: [chargingStop(1), chargingStop(2)] };
    expect(chargingPlanSchema.safeParse(two).success).toBe(true);
    expect(chargingPlanSchema.safeParse({ ...plan, stops: [chargingStop(2), chargingStop(1)] }).success).toBe(false);
  });

  it('represents no compatible reachable station without inventing one', () => {
    expect(
      chargingPlanSchema.safeParse({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        vehicleCompatibility: knownCompat(),
        rejected: { incompatibleConnector: 3, unreachableWithReserve: 1, missingPowerData: 2, missingConnectorData: 1 },
      }).success,
    ).toBe(true);
  });
});

const est = (value: number, lower: number | null = null, upper: number | null = null) => ({ value, lower, upper });
const stopIssues = (stop: unknown) => {
  const r = chargingStopSchema.safeParse(stop);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('ChargingStop physics (no impossible or invented values)', () => {
  it('requires known station power: a charge time cannot be computed without it', () => {
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), stationPowerKw: null }).success).toBe(false);
    // A candidate may still have unknown power: it carries no charge time.
    expect(chargingCandidateSchema.safeParse({ ...chargingCandidate(1), stationPowerKw: null }).success).toBe(true);
  });

  it('departure SOC must be above arrival SOC', () => {
    expect(stopIssues({ ...chargingStop(1), departureSocPercent: 30 })).toContain('departure SOC must be above the arrival SOC');
    expect(stopIssues({ ...chargingStop(1), departureSocPercent: 60 })).toContain('departure SOC must be above the arrival SOC');
  });

  it('charge time and effective power must be positive', () => {
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), estimatedChargeSeconds: est(0) }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), estimatedChargeSeconds: est(600, 0, 900) }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), effectivePowerKw: est(-5) }).success).toBe(false);
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), effectivePowerKw: est(0) }).success).toBe(false);
  });

  it('effective power cannot exceed the station power (value or upper bound)', () => {
    expect(stopIssues({ ...chargingStop(1), effectivePowerKw: est(500) })).toContain('effective power cannot exceed the station power');
    expect(stopIssues({ ...chargingStop(1), effectivePowerKw: est(50, 40, 80) })).toContain(
      'effective power cannot exceed the station power',
    );
    expect(chargingStopSchema.safeParse({ ...chargingStop(1), effectivePowerKw: est(50, 40, 60) }).success).toBe(true);
  });

  it('reachability margin cannot be negative (a stop below reserve is not reachable with reserve)', () => {
    const stop = chargingStop(1);
    expect(
      chargingStopSchema.safeParse({ ...stop, reachability: { reachableWithReserve: true, arrivalMarginPercent: -10 } }).success,
    ).toBe(false);
    expect(
      chargingStopSchema.safeParse({ ...stop, reachability: { reachableWithReserve: false, arrivalMarginPercent: 10 } }).success,
    ).toBe(false);
  });
});

describe('Charging availability claims (ARCHITECTURE §39)', () => {
  const available = {
    state: 'AVAILABLE' as const,
    availableCount: 2,
    totalCount: 4,
    freshness: 'FRESH' as const,
    provenance: { ...prov('test-ocpi'), sourceType: 'OCPI' as const },
  };
  const withAvailability = (availability: unknown) => chargingStopSchema.safeParse({ ...chargingStop(1), availability }).success;

  it('accepts an observed availability with provenance and FRESH or STALE freshness', () => {
    expect(withAvailability(available)).toBe(true);
    expect(withAvailability({ ...available, freshness: 'STALE' })).toBe(true);
    expect(withAvailability({ ...available, state: 'OCCUPIED', availableCount: 0 })).toBe(true);
  });

  it('rejects a state claim without provenance or observation time', () => {
    expect(withAvailability({ ...available, provenance: null })).toBe(false);
    const noObservedAt: Record<string, unknown> = { ...available.provenance };
    delete noObservedAt.observedAt;
    expect(withAvailability({ ...available, provenance: noObservedAt })).toBe(false);
  });

  it('rejects a state claim from an expired, unknown, conflicting or unavailable observation', () => {
    for (const freshness of ['EXPIRED', 'UNKNOWN', 'CONFLICTING', 'UNAVAILABLE']) {
      expect(withAvailability({ ...available, freshness }), freshness).toBe(false);
    }
  });

  it('rejects contradictory counts', () => {
    expect(withAvailability({ ...available, availableCount: 5 })).toBe(false);
    expect(withAvailability({ ...available, availableCount: 0 })).toBe(false);
    expect(withAvailability({ ...available, state: 'OFFLINE', availableCount: 2 })).toBe(false);
    expect(withAvailability({ ...availabilityUnknown(), availableCount: 1 })).toBe(false);
  });

  it('keeps UNKNOWN availability representable without provenance, but FRESH freshness needs provenance', () => {
    expect(withAvailability(availabilityUnknown())).toBe(true);
    expect(withAvailability({ ...availabilityUnknown(), freshness: 'FRESH' })).toBe(false);
  });

  it('rejects unknown keys (strict)', () => {
    expect(withAvailability({ ...available, slots: 3 })).toBe(false);
  });
});

describe('ISO 4217 currency allowlist', () => {
  const accepts = (code: unknown) => currencyCodeSchema.safeParse(code).success;

  it('accepts standard currencies, including INR, USD and EUR', () => {
    for (const code of ['INR', 'USD', 'EUR', 'GBP', 'JPY', 'AED', 'NPR', 'LKR', 'BDT', 'BTN', 'XAF', 'XOF', 'XCD']) {
      expect(accepts(code), code).toBe(true);
    }
  });

  it('rejects unassigned codes, lowercase and non-strings', () => {
    for (const code of ['ABC', 'AAA', 'XYZ', 'QQQ', 'inr', 'Inr', ' INR', 'INR ', 'IN', 'INRR', '', null, undefined, 356]) {
      expect(accepts(code), String(code)).toBe(false);
    }
  });

  it('rejects no-currency, testing, fund, precious-metal and unit-of-account codes', () => {
    const excluded = [
      'XXX', 'XTS',
      'BOV', 'CHE', 'CHW', 'CLF', 'COU', 'MXV', 'USN', 'UYI', 'UYW', 'XAD',
      'XAG', 'XAU', 'XPD', 'XPT',
      'XBA', 'XBB', 'XBC', 'XBD', 'XDR', 'XSU', 'XUA',
    ];
    for (const code of excluded) expect(accepts(code), code).toBe(false);
    expect(ISO_4217_CURRENCY_CODES.some((c) => excluded.includes(c))).toBe(false);
  });

  it('is a clean list: unique, sorted, three uppercase letters', () => {
    expect(new Set(ISO_4217_CURRENCY_CODES).size).toBe(ISO_4217_CURRENCY_CODES.length);
    expect([...ISO_4217_CURRENCY_CODES].sort()).toEqual([...ISO_4217_CURRENCY_CODES]);
    expect(ISO_4217_CURRENCY_CODES.every((c) => /^[A-Z]{3}$/.test(c))).toBe(true);
  });
});

describe('Charging candidates', () => {
  it('rejects duplicate candidate stations', () => {
    const r = chargingPlanSchema.safeParse({
      outcome: 'COMPATIBILITY_UNKNOWN',
      vehicleCompatibility: unknownCompat(),
      candidates: [chargingCandidate(1), chargingCandidate(1)],
      rejected: rejected(),
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toContain('duplicate station in candidates');
  });
});
