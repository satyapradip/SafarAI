import { describe, expect, it } from 'vitest';
import { PlanItineraryRequestSchema, TripItineraryResponseSchema, isIsoCalendarDate, tripIntentSchema } from '../index.js';

const place = { name: 'Pune', latitude: 18.5, longitude: 73.8 };
const intent = { origin: place, destination: { ...place, name: 'Nashik' }, startDate: '2026-11-20' };

describe('start date and departure time contract (DEC-072)', () => {
  it.each(['2026-11-20', '2028-02-29'])('accepts the real date %s', (date) => {
    expect(isIsoCalendarDate(date)).toBe(true);
    expect(tripIntentSchema.safeParse({ ...intent, startDate: date }).success).toBe(true);
    expect(PlanItineraryRequestSchema.safeParse({ ...intent, startDate: date }).success).toBe(true);
  });

  // Each passed the old `min(10)` rule or `z.string()`, and then repeated as the same date on every day.
  it.each(['not-a-real-date', '2026-02-31', '2027-02-29', '20-11-2026', '2026-11-20T10:00:00Z', ''])('rejects %j', (date) => {
    expect(isIsoCalendarDate(date)).toBe(false);
    expect(tripIntentSchema.safeParse({ ...intent, startDate: date }).success).toBe(false);
    expect(PlanItineraryRequestSchema.safeParse({ ...intent, startDate: date }).success).toBe(false);
  });

  it('a request without a date defaults to a real calendar date', () => {
    const parsed = PlanItineraryRequestSchema.parse({ origin: intent.origin, destination: intent.destination });
    expect(isIsoCalendarDate(parsed.startDate)).toBe(true);
  });

  it('a departure time is optional and must be a 24-hour time', () => {
    expect(tripIntentSchema.safeParse({ ...intent, departureTime: '23:59' }).success).toBe(true);
    expect(tripIntentSchema.parse(intent).departureTime).toBeUndefined();
    for (const bad of ['24:00', '7:00', '07:60', 'morning']) {
      expect(tripIntentSchema.safeParse({ ...intent, departureTime: bad }).success).toBe(false);
    }
  });

  it('driving conditions use the route request bounds and reject unknown fields', () => {
    const conditions = { ambientTemperatureC: 30, hvacActive: false, payloadKg: 100 };
    expect(PlanItineraryRequestSchema.safeParse({ ...intent, drivingConditions: conditions }).success).toBe(true);
    expect(PlanItineraryRequestSchema.safeParse({ ...intent, drivingConditions: { ...conditions, ambientTemperatureC: 99 } }).success).toBe(false);
    expect(PlanItineraryRequestSchema.safeParse({ ...intent, drivingConditions: { ...conditions, invented: 1 } }).success).toBe(false);
  });

  it('new day fields stay optional, so a stored itinerary from before them still parses', () => {
    const shape = TripItineraryResponseSchema.shape;
    for (const field of ['pace', 'departure', 'energyConditions', 'placesSource'] as const) {
      expect(shape[field].safeParse(undefined).success).toBe(true);
    }
  });
});
