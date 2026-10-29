import { z } from 'zod';

/**
 * Reference-based itinerary (ARCHITECTURE §16, RULES §4, FR-15/FR-17).
 *
 * Items reference objects that already exist in the TripPlan (route segments, charging stops,
 * places, origin, destination, safety advisories, weather checkpoints). They carry only narrative
 * text and ordering. Operational facts (SOC, coordinates, charger power, tariff, cost, times) are
 * never stored here; they are read from the referenced objects. Every reference is by stable id
 * (or route position) and is checked against the plan by `tripPlanSchema`, together with the
 * itinerary's order: one DEPART first, one ARRIVE, route items in route order, OVERNIGHT ending a day.
 */

export const itineraryRefSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ORIGIN') }).strict(),
  z.object({ type: z.literal('DESTINATION') }).strict(),
  z
    .object({
      type: z.literal('ROUTE_SEGMENT'),
      fromMeters: z.number().finite().nonnegative(),
      toMeters: z.number().finite().nonnegative(),
    })
    .strict(),
  z.object({ type: z.literal('CHARGING_STOP'), stationId: z.string().uuid() }).strict(),
  z.object({ type: z.literal('PLACE'), placeId: z.string().uuid() }).strict(),
]);
export type ItineraryRef = z.infer<typeof itineraryRefSchema>;

export const itineraryWarningRefSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('SAFETY_ADVISORY'), advisoryId: z.string().min(1) }).strict(),
  z.object({ type: z.literal('WEATHER_CHECKPOINT'), checkpointId: z.string().min(1) }).strict(),
]);
export type ItineraryWarningRef = z.infer<typeof itineraryWarningRefSchema>;

export const ItineraryItemKindEnum = {
  DEPART: 'DEPART',
  DRIVE: 'DRIVE',
  CHARGING_STOP: 'CHARGING_STOP',
  PLACE_VISIT: 'PLACE_VISIT',
  OVERNIGHT: 'OVERNIGHT',
  ARRIVE: 'ARRIVE',
} as const;
export type ItineraryItemKind = (typeof ItineraryItemKindEnum)[keyof typeof ItineraryItemKindEnum];
export const itineraryItemKindSchema = z.nativeEnum(ItineraryItemKindEnum);

/** Which reference type each item kind must point at. */
export const ITINERARY_KIND_REF: Readonly<Record<ItineraryItemKind, ItineraryRef['type']>> = {
  DEPART: 'ORIGIN',
  DRIVE: 'ROUTE_SEGMENT',
  CHARGING_STOP: 'CHARGING_STOP',
  PLACE_VISIT: 'PLACE',
  OVERNIGHT: 'PLACE',
  ARRIVE: 'DESTINATION',
};

export const tripPlanItineraryItemSchema = z
  .object({
    id: z.string().min(1),
    kind: itineraryItemKindSchema,
    ref: itineraryRefSchema,
    title: z.string().min(1),
    description: z.string().min(1).nullable(),
    reason: z.string().min(1).nullable(),
    warningRefs: z.array(itineraryWarningRefSchema),
    /** FR-15: the visited place replaces an outdoor place because of a referenced forecast. */
    weatherAlternative: z
      .object({
        originalPlaceId: z.string().uuid(),
        reason: z.string().min(1),
        weatherCheckpointId: z.string().min(1),
      })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (ITINERARY_KIND_REF[item.kind] !== item.ref.type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ref'],
        message: `${item.kind} items must reference ${ITINERARY_KIND_REF[item.kind]}`,
      });
    }
    if (item.ref.type === 'ROUTE_SEGMENT' && item.ref.fromMeters >= item.ref.toMeters) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ref'], message: 'route segment must have positive length' });
    }
    if (item.weatherAlternative) {
      if (item.kind !== 'PLACE_VISIT') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['weatherAlternative'],
          message: 'only PLACE_VISIT items can be weather alternatives',
        });
      } else if (item.ref.type === 'PLACE' && item.ref.placeId === item.weatherAlternative.originalPlaceId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['weatherAlternative', 'originalPlaceId'],
          message: 'an alternative must be a different place',
        });
      }
    }
  });
export type TripPlanItineraryItem = z.infer<typeof tripPlanItineraryItemSchema>;

export const tripPlanItineraryDaySchema = z
  .object({
    dayNumber: z.number().int().min(1),
    /** YYYY-MM-DD; must equal intent.startDate + (dayNumber - 1) (checked on the TripPlan). */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    summary: z.string().min(1).nullable(),
    items: z.array(tripPlanItineraryItemSchema),
  })
  .strict();
export type TripPlanItineraryDay = z.infer<typeof tripPlanItineraryDaySchema>;

export const itineraryGeneratorSchema = z.discriminatedUnion('source', [
  z
    .object({
      source: z.literal('AI'),
      provider: z.string().min(1),
      model: z.string().min(1),
      promptVersion: z.string().min(1),
    })
    .strict(),
  z.object({ source: z.literal('DETERMINISTIC') }).strict(),
]);

export const tripPlanItinerarySchema = z
  .object({
    generatedBy: itineraryGeneratorSchema,
    title: z.string().min(1).nullable(),
    days: z.array(tripPlanItineraryDaySchema).min(1),
  })
  .strict()
  .superRefine((it, ctx) => {
    it.days.forEach((day, i) => {
      if (day.dayNumber !== i + 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['days', i, 'dayNumber'], message: 'days must be numbered 1..n' });
      }
    });
    const ids = it.days.flatMap((d) => d.items.map((item) => item.id));
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['days'], message: 'duplicate itinerary item id' });
    }
  });
export type TripPlanItinerary = z.infer<typeof tripPlanItinerarySchema>;
