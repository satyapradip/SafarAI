import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { factSchema, provenanceSchema, type Fact, type FactObservation } from '../index.js';
import { NOW, prov } from './plan-fixtures.js';

const fact = factSchema(z.number());

describe('Fact<T> (ARCHITECTURE §27 quality axis)', () => {
  it('accepts a FRESH fact with value and provenance', () => {
    expect(fact.safeParse({ freshness: 'FRESH', value: 21, provenance: prov() }).success).toBe(true);
  });

  it('accepts STALE and EXPIRED facts with value and provenance', () => {
    expect(fact.safeParse({ freshness: 'STALE', value: 21, provenance: prov() }).success).toBe(true);
    expect(fact.safeParse({ freshness: 'EXPIRED', value: 21, provenance: prov() }).success).toBe(true);
  });

  it('rejects a FRESH fact without a value', () => {
    expect(fact.safeParse({ freshness: 'FRESH', value: null, provenance: prov() }).success).toBe(false);
    expect(fact.safeParse({ freshness: 'FRESH', provenance: prov() }).success).toBe(false);
  });

  it('rejects a known fact without provenance', () => {
    for (const freshness of ['FRESH', 'STALE', 'EXPIRED']) {
      expect(fact.safeParse({ freshness, value: 21, provenance: null }).success, freshness).toBe(false);
    }
  });

  it('accepts UNKNOWN with no value, with or without provenance', () => {
    expect(fact.safeParse({ freshness: 'UNKNOWN', value: null, provenance: null }).success).toBe(true);
    expect(fact.safeParse({ freshness: 'UNKNOWN', value: null, provenance: prov() }).success).toBe(true);
    expect(fact.safeParse({ freshness: 'UNKNOWN', value: 0, provenance: null }).success).toBe(false);
  });

  it('accepts UNAVAILABLE only with no value and a reason', () => {
    expect(
      fact.safeParse({ freshness: 'UNAVAILABLE', value: null, provenance: null, reason: 'PROVIDER_NOT_CONFIGURED' }).success,
    ).toBe(true);
    expect(fact.safeParse({ freshness: 'UNAVAILABLE', value: null, provenance: null }).success).toBe(false);
    expect(fact.safeParse({ freshness: 'UNAVAILABLE', value: 0, provenance: null, reason: 'NO_SOURCE' }).success).toBe(false);
  });

  const observations = [
    { value: 21, provenance: prov('source-a') },
    { value: 24, provenance: prov('source-b') },
  ];

  it('CONFLICTING keeps every observation and picks no value', () => {
    const parsed = fact.parse({ freshness: 'CONFLICTING', value: null, provenance: null, observations });
    expect(parsed.value).toBeNull();
    expect(parsed.freshness === 'CONFLICTING' && parsed.observations.map((o) => o.value)).toEqual([21, 24]);
    // A value may not be picked silently, and the observations may not be dropped.
    expect(fact.safeParse({ freshness: 'CONFLICTING', value: 21, provenance: null, observations }).success).toBe(false);
    expect(fact.safeParse({ freshness: 'CONFLICTING', value: null, provenance: null }).success).toBe(false);
  });

  it('CONFLICTING needs at least two observations that actually disagree, each with provenance', () => {
    const conflicting = (obs: unknown) => fact.safeParse({ freshness: 'CONFLICTING', value: null, provenance: null, observations: obs });
    expect(conflicting([observations[0]]).success).toBe(false);
    expect(conflicting([observations[0], { value: 21, provenance: prov('source-b') }]).success).toBe(false);
    expect(conflicting([observations[0], { value: 24, provenance: null }]).success).toBe(false);
  });

  it('rejects value schemas that accept null or undefined (a fresh fact cannot be null)', () => {
    expect(() => factSchema(z.number().nullable())).toThrow(/must not accept null or undefined/);
    expect(() => factSchema(z.number().optional())).toThrow(/must not accept null or undefined/);
    expect(() => factSchema(z.number().nullish())).toThrow();
    expect(() => factSchema(z.unknown())).toThrow();
  });

  it('rejects unknown keys inside a fact provenance (strict canonical contract)', () => {
    expect(fact.safeParse({ freshness: 'FRESH', value: 21, provenance: { ...prov(), invented: true } }).success).toBe(false);
  });
});

// Compile-time check: `Fact<T>` is exactly the type the Zod schema infers (checked by `tsc`).
type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
type InferredFact = z.infer<typeof fact>;
const factTypeMatchesSchema: Equal<InferredFact, Fact<number>> = true;
const factObservationTypeMatches: Equal<
  Extract<InferredFact, { freshness: 'CONFLICTING' }>['observations'][number],
  FactObservation<number>
> = true;

describe('Fact<T> type', () => {
  it('matches the Zod-inferred type (enforced at compile time)', () => {
    expect(factTypeMatchesSchema && factObservationTypeMatches).toBe(true);
  });
});

describe('neutral provenance source types', () => {
  it('describes non-charging providers truthfully', () => {
    for (const sourceType of ['COMMERCIAL_API', 'OPEN_DATA_API', 'OCPI']) {
      expect(provenanceSchema.safeParse({ sourceType, sourceName: 'x', fetchedAt: NOW }).success, sourceType).toBe(true);
    }
    expect(provenanceSchema.safeParse({ sourceType: 'MADE_UP', sourceName: 'x', fetchedAt: NOW }).success).toBe(false);
  });
});
