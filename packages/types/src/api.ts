import { z } from 'zod';

/** Pagination details, nested under `meta.pagination`-style fields are kept flat for compatibility. */
export interface PaginationMeta {
  page?: number;
  limit?: number;
  totalCount?: number;
  totalPages?: number;
}

/** Canonical response metadata (ARCHITECTURE §23). Always present on enveloped responses. */
export const apiMetaSchema = z.object({
  requestId: z.string().min(1),
  timestamp: z.string().datetime(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  totalCount: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().nonnegative().optional(),
});
export type ApiMeta = z.infer<typeof apiMetaSchema>;

export const apiErrorDetailSchema = z.object({
  field: z.string().optional(),
  message: z.string(),
  code: z.string().optional(),
});
export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;

export const apiErrorBodySchema = z.object({
  code: z.string().min(1),
  message: z.string(),
  details: z.unknown().optional(),
  /** @deprecated use `meta.timestamp`. Retained only so existing clients keep working. */
  timestamp: z.string().optional(),
});

export const apiSuccessSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    success: z.literal(true),
    data,
    meta: apiMetaSchema,
  });

export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: apiErrorBodySchema,
  meta: apiMetaSchema,
});

/** The single canonical envelope: discriminated on `success`. */
export const apiResponseSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.discriminatedUnion('success', [apiSuccessSchema(data), apiErrorSchema]);

/**
 * Handler-authored bodies. `meta` is optional here because the envelope middleware
 * (backend `envelope.middleware`) finalises `meta.requestId` / `meta.timestamp` on every
 * response, so the wire format is always the canonical `ApiEnvelope`.
 */
export interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: Partial<ApiMeta>;
}

export interface ApiErrorResponse {
  success: false;
  error: z.infer<typeof apiErrorBodySchema>;
  meta?: Partial<ApiMeta>;
}

/** Wire format: canonical envelope with mandatory meta. */
export type ApiEnvelope<T> =
  | { success: true; data: T; meta: ApiMeta }
  | { success: false; error: z.infer<typeof apiErrorBodySchema>; meta: ApiMeta };

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
