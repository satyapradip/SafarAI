import { z } from 'zod';
import { factSchema } from '../provenance/index.js';
import { InputSourceEnum, sourcedValue } from './status.js';

/**
 * EV energy estimate (ARCHITECTURE §8, RULES §7, FR-06). Deterministic engine output, always an
 * estimate. Inputs record what was actually used and where it came from; nothing is defaulted.
 */

/** A deterministic estimate. Bounds are null when not computed (never 0 as a stand-in). */
export const estimateSchema = z
  .object({
    value: z.number().finite(),
    lower: z.number().finite().nullable(),
    upper: z.number().finite().nullable(),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (e.lower !== null && e.lower > e.value) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['lower'], message: 'lower bound exceeds value' });
    }
    if (e.upper !== null && e.upper < e.value) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['upper'], message: 'upper bound is below value' });
    }
  });
export type Estimate = z.infer<typeof estimateSchema>;

const inRange = (min: number, max: number) => (e: Estimate) =>
  e.value >= min && e.value <= max && (e.lower === null || e.lower >= min) && (e.upper === null || e.upper <= max);

/** SOC estimate in percent: value and bounds within 0..100. */
export const socEstimateSchema = estimateSchema.refine(inRange(0, 100), { message: 'SOC estimate must be within 0..100' });

/** Non-negative estimate (energy, distance, time). */
export const nonNegativeEstimateSchema = estimateSchema.refine(inRange(0, Number.MAX_VALUE), {
  message: 'estimate must be non-negative',
});

/** Strictly positive estimate (power, charge duration): value and lower bound above zero. */
export const positiveEstimateSchema = estimateSchema.refine((e) => e.value > 0 && (e.lower === null || e.lower > 0), {
  message: 'estimate must be positive',
});

export const elevationProfileSchema = z
  .object({
    totalGainMeters: z.number().finite().nonnegative(),
    totalLossMeters: z.number().finite().nonnegative(),
    minMeters: z.number().finite(),
    maxMeters: z.number().finite(),
  })
  .strict()
  .refine((p) => p.minMeters <= p.maxMeters, { message: 'minMeters exceeds maxMeters' });
export type ElevationProfile = z.infer<typeof elevationProfileSchema>;

const vehicleProfileOrUser: [typeof InputSourceEnum.VEHICLE_PROFILE, typeof InputSourceEnum.USER_ENTERED] = [
  InputSourceEnum.VEHICLE_PROFILE,
  InputSourceEnum.USER_ENTERED,
];

/** Starting SOC with its source and observation time (PAGES §6.3). */
export const startingSocSchema = z
  .object({
    percent: z.number().min(0).max(100),
    source: z.enum([InputSourceEnum.USER_ENTERED, InputSourceEnum.VEHICLE_PROFILE, InputSourceEnum.LIVE_TELEMETRY]),
    observedAt: z.string().datetime().nullable(),
  })
  .strict();
export type StartingSoc = z.infer<typeof startingSocSchema>;

const notModelled = z.object({ status: z.literal('NOT_MODELLED') }).strict();

/** Payload is modelled only when the user supplied it; it is never estimated from traveler count. */
export const payloadInputSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('MODELLED'),
      kg: z.number().finite().nonnegative(),
      source: z.literal(InputSourceEnum.USER_ENTERED),
    })
    .strict(),
  notModelled,
]);

export const ambientTemperatureInputSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('MODELLED'),
      celsius: z.number().finite().min(-60).max(60),
      source: z.enum([InputSourceEnum.USER_ENTERED, InputSourceEnum.WEATHER_FORECAST]),
    })
    .strict(),
  notModelled,
]);

/** HVAC is a comfort input taken from the planning policy (USER_SELECTED); no default exists. */
export const hvacInputSchema = z.union([
  z
    .object({
      status: z.literal('MODELLED'),
      active: z.boolean(),
      targetCabinTempC: z.number().min(16).max(30).nullable(),
    })
    .strict()
    .refine((h) => !h.active || h.targetCabinTempC !== null, {
      message: 'active HVAC requires a target cabin temperature',
      path: ['targetCabinTempC'],
    }),
  notModelled,
]);

export const energyInputsSchema = z
  .object({
    usableCapacityKwh: sourcedValue(z.number().positive(), vehicleProfileOrUser),
    baseConsumptionKwhPerKm: sourcedValue(z.number().positive(), vehicleProfileOrUser),
    startingSoc: startingSocSchema,
    payload: payloadInputSchema,
    ambientTemperature: ambientTemperatureInputSchema,
    hvac: hvacInputSchema,
    /** Terrain from an elevation provider. UNAVAILABLE when no provider answered; never synthesized. */
    elevation: factSchema(elevationProfileSchema),
  })
  .strict();
export type EnergyInputs = z.infer<typeof energyInputsSchema>;

/** A modelling assumption the engine actually applied (RULES §7 `assumptions[]`). */
export const energyAssumptionSchema = z
  .object({
    code: z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'assumption codes are SCREAMING_SNAKE_CASE'),
    description: z.string().min(1),
    value: z.union([z.number().finite(), z.string(), z.boolean()]).nullable(),
  })
  .strict();
export type EnergyAssumption = z.infer<typeof energyAssumptionSchema>;

export const energyResultSchema = z
  .object({
    engine: z.object({ name: z.string().min(1), version: z.string().min(1) }).strict(),
    inputs: energyInputsSchema,
    assumptions: z.array(energyAssumptionSchema),
    energyKwh: nonNegativeEstimateSchema,
    /** Arrival SOC without any charging (baseline). */
    arrivalSocPercent: socEstimateSchema,
    minimumSoc: z
      .object({ percent: socEstimateSchema, atDistanceMeters: z.number().finite().nonnegative() })
      .strict(),
    estimatedRangeMeters: nonNegativeEstimateSchema,
    socProfile: z
      .array(z.object({ distanceMeters: z.number().finite().nonnegative(), socPercent: socEstimateSchema }).strict())
      .min(2),
    segments: z.array(
      z
        .object({
          fromMeters: z.number().finite().nonnegative(),
          toMeters: z.number().finite().nonnegative(),
          /** Net segment energy; negative when regeneration exceeds consumption. */
          energyKwh: z.number().finite(),
        })
        .strict()
        .refine((s) => s.fromMeters <= s.toMeters, { message: 'segment fromMeters exceeds toMeters' }),
    ),
    breakdown: z
      .object({
        aerodynamicKwh: z.number().finite(),
        rollingResistanceKwh: z.number().finite(),
        elevationNetKwh: z.number().finite(),
        regenerativeRecoveryKwh: z.number().finite(),
        hvacAuxiliaryKwh: z.number().finite(),
      })
      .strict(),
    /** Derived: the minimum SOC falls below the policy's minimum arrival SOC. */
    belowMinimumReserve: z.boolean(),
    confidence: z.number().min(0).max(1),
    confidenceReason: z.string().min(1),
  })
  .strict()
  .superRefine((r, ctx) => {
    for (let i = 1; i < r.socProfile.length; i++) {
      if (r.socProfile[i].distanceMeters < r.socProfile[i - 1].distanceMeters) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['socProfile', i, 'distanceMeters'],
          message: 'socProfile must be ordered by distance',
        });
      }
    }
  });
export type EnergyResult = z.infer<typeof energyResultSchema>;
