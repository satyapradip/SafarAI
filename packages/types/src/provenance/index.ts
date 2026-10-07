import { z } from 'zod';
import { providerSourceTypeSchema, freshnessStateSchema } from '../enums.js';

/** Provenance retained for every provider-derived record (ARCHITECTURE §27). */
export const provenanceSchema = z.object({
  sourceType: providerSourceTypeSchema,
  sourceName: z.string().min(1),
  sourceRecordId: z.string().nullable().optional(),
  fetchedAt: z.string().datetime(),
  observedAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
  rawPayloadHash: z.string().nullable().optional(),
});
export type Provenance = z.infer<typeof provenanceSchema>;

/**
 * A fact whose value may be unknown. `value: null` means UNKNOWN and must never be
 * rendered or computed as zero/false/empty.
 */
export const knownOrUnknown = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({
    value: valueSchema.nullable(),
    freshness: freshnessStateSchema,
    provenance: provenanceSchema.nullable(),
  });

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
