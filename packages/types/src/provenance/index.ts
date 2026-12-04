import { z } from 'zod';
import { dataSourceTypeSchema, freshnessStateSchema, FreshnessStateEnum } from '../enums.js';

/** Provenance retained for every provider-derived record (ARCHITECTURE §27). */
export const provenanceSchema = z.object({
  sourceType: dataSourceTypeSchema,
  sourceName: z.string().min(1),
  sourceRecordId: z.string().nullable().optional(),
  fetchedAt: z.string().datetime(),
  observedAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
  rawPayloadHash: z.string().nullable().optional(),
});
export type Provenance = z.infer<typeof provenanceSchema>;

/** Provenance as embedded in canonical (strict) contracts: unknown keys are rejected. */
export const strictProvenanceSchema = provenanceSchema.strict();

/**
 * A fact whose value may be unknown. `value: null` means UNKNOWN and must never be
 * rendered or computed as zero/false/empty.
 *
 * @deprecated Use `factSchema`, which ties the value to its quality state. Kept until existing
 * consumers migrate.
 */
export const knownOrUnknown = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({
    value: valueSchema.nullable(),
    freshness: freshnessStateSchema,
    provenance: provenanceSchema.nullable(),
  });

/** Why an external fact has no value at all (fact quality UNAVAILABLE). */
export const FactUnavailableReasonEnum = {
  /** No provider is configured for this fact. */
  PROVIDER_NOT_CONFIGURED: 'PROVIDER_NOT_CONFIGURED',
  /** The provider was asked but failed (timeout, error, invalid response). */
  PROVIDER_FAILED: 'PROVIDER_FAILED',
  /** No supported source exists for this fact. */
  NO_SOURCE: 'NO_SOURCE',
} as const;
export type FactUnavailableReason = (typeof FactUnavailableReasonEnum)[keyof typeof FactUnavailableReasonEnum];
export const factUnavailableReasonSchema = z.nativeEnum(FactUnavailableReasonEnum);

/**
 * External fact with the ARCHITECTURE §27 quality axis (FRESH | STALE | EXPIRED | UNKNOWN |
 * CONFLICTING | UNAVAILABLE) as the discriminator:
 * - FRESH / STALE / EXPIRED: a value AND its provenance are required.
 * - UNKNOWN: the source was asked but did not report a value. `value` is null.
 * - UNAVAILABLE: no source, or the source could not be reached. `value` is null, `reason` required.
 * - CONFLICTING: sources disagree. `value` is null (no single value is picked silently); every
 *   conflicting observation is retained with its value and provenance (ARCHITECTURE §28).
 *
 * The value schema must not accept null or undefined: a known fact always has a value. Passing
 * such a schema is a programming error and throws when the fact schema is built.
 */
export const factSchema = <T extends z.ZodTypeAny>(valueSchema: T) => {
  if (valueSchema.safeParse(null).success || valueSchema.safeParse(undefined).success) {
    throw new Error('factSchema: the value schema must not accept null or undefined');
  }
  const observation = z.object({ value: valueSchema, provenance: strictProvenanceSchema }).strict();
  return z
    .discriminatedUnion('freshness', [
      z
        .object({ freshness: z.literal(FreshnessStateEnum.FRESH), value: valueSchema, provenance: strictProvenanceSchema })
        .strict(),
      z
        .object({ freshness: z.literal(FreshnessStateEnum.STALE), value: valueSchema, provenance: strictProvenanceSchema })
        .strict(),
      z
        .object({ freshness: z.literal(FreshnessStateEnum.EXPIRED), value: valueSchema, provenance: strictProvenanceSchema })
        .strict(),
      z
        .object({
          freshness: z.literal(FreshnessStateEnum.UNKNOWN),
          value: z.null(),
          provenance: strictProvenanceSchema.nullable(),
        })
        .strict(),
      z
        .object({
          freshness: z.literal(FreshnessStateEnum.UNAVAILABLE),
          value: z.null(),
          provenance: z.null(),
          reason: factUnavailableReasonSchema,
        })
        .strict(),
      z
        .object({
          freshness: z.literal(FreshnessStateEnum.CONFLICTING),
          value: z.null(),
          provenance: z.null(),
          observations: z.array(observation).min(2),
        })
        .strict(),
    ])
    .superRefine((fact, ctx) => {
      if (fact.freshness !== FreshnessStateEnum.CONFLICTING) return;
      // Generic narrowing does not reach `observations`; the CONFLICTING variant always has it.
      const observations = (fact as unknown as { observations: { value: unknown }[] }).observations;
      // Parsed values have a stable key order, so serialization compares them structurally.
      const distinct = new Set(observations.map((o) => JSON.stringify(o.value)));
      if (distinct.size < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['observations'],
          message: 'CONFLICTING requires at least two observations with different values',
        });
      }
    });
};
export type FactObservation<T> = { value: T; provenance: Provenance };
export type Fact<T> =
  | { freshness: 'FRESH'; value: T; provenance: Provenance }
  | { freshness: 'STALE'; value: T; provenance: Provenance }
  | { freshness: 'EXPIRED'; value: T; provenance: Provenance }
  | { freshness: 'UNKNOWN'; value: null; provenance: Provenance | null }
  | { freshness: 'UNAVAILABLE'; value: null; provenance: null; reason: FactUnavailableReason }
  | { freshness: 'CONFLICTING'; value: null; provenance: null; observations: FactObservation<T>[] };

/**
 * Deterministic freshness evaluation. No provenance or no usable timestamp => UNKNOWN.
 * `staleAfterMs` marks data older than that (but not yet expired) as STALE.
 */
export function evaluateFreshness(
  p: Pick<Provenance, 'observedAt' | 'fetchedAt' | 'expiresAt'> | null | undefined,
  now: Date,
  staleAfterMs?: number,
): z.infer<typeof freshnessStateSchema> {
  if (!p) return 'UNKNOWN';
  if (p.expiresAt) {
    const exp = Date.parse(p.expiresAt);
    if (!Number.isNaN(exp) && exp <= now.getTime()) return 'EXPIRED';
  }
  const ref = p.observedAt ?? p.fetchedAt;
  const refMs = ref ? Date.parse(ref) : NaN;
  if (Number.isNaN(refMs)) return 'UNKNOWN';
  if (staleAfterMs !== undefined && now.getTime() - refMs > staleAfterMs) return 'STALE';
  return 'FRESH';
}
