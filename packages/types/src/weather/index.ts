import { z } from 'zod';
import { provenanceSchema } from '../provenance/index.js';
import { freshnessStateSchema } from '../enums.js';

/**
 * Weather snapshot contract. Every measurement is nullable: a provider that did not report
 * a value yields `null` (UNKNOWN), never 0. Providers are implemented in Phase 8.
 */
export const weatherSnapshotSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  forecastFor: z.string().datetime(),
  temperatureC: z.number().nullable(),
  precipitationMm: z.number().nonnegative().nullable(),
  /** Probability of precipitation (FR-14). `null` = not reported; never 0 as a stand-in. */
  precipitationProbabilityPercent: z.number().min(0).max(100).nullable(),
  windSpeedKmh: z.number().nonnegative().nullable(),
  conditionCode: z.string().nullable(),
  freshness: freshnessStateSchema,
  provenance: provenanceSchema,
});
export type WeatherSnapshot = z.infer<typeof weatherSnapshotSchema>;
