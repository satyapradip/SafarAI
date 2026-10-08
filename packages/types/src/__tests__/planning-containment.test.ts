import { describe, it, expect } from 'vitest';
import { PlanItineraryRequestSchema, DayPlanSchema, evParamsSchema, routePlanRequestSchema } from '../index.js';

const route = {
  origin: { name: 'A', latitude: 19.07, longitude: 72.87 },
  destination: { name: 'B', latitude: 18.52, longitude: 73.85 },
};

describe('Planning contracts never invent vehicle facts', () => {
  it('PlanItineraryRequestSchema leaves missing battery, SOC and vehicle model unknown', () => {
    const parsed = PlanItineraryRequestSchema.parse({ ...route, mode: 'EV' });
    expect(parsed.batteryCapacityKwh).toBeUndefined();
    expect(parsed.startingSocPercent).toBeUndefined();
    expect(parsed.vehicleModel).toBeUndefined();
  });

  it('PlanItineraryRequestSchema keeps supplied vehicle facts', () => {
    const parsed = PlanItineraryRequestSchema.parse({
      ...route,
      batteryCapacityKwh: 50.3,
      startingSocPercent: 70,
      vehicleModel: 'MG ZS EV',
    });
    expect(parsed).toMatchObject({ batteryCapacityKwh: 50.3, startingSocPercent: 70, vehicleModel: 'MG ZS EV' });
  });

  it('evParamsSchema rejects missing vehicle facts instead of defaulting them', () => {
    const complete = { vehicleModel: 'MG ZS EV', batteryCapacityKwh: 50.3, startingSocPercent: 95 };
    expect(evParamsSchema.safeParse(complete).success).toBe(true);
    for (const key of ['vehicleModel', 'batteryCapacityKwh', 'startingSocPercent'] as const) {
      const partial: Partial<typeof complete> = { ...complete };
      delete partial[key];
      expect(evParamsSchema.safeParse(partial).success, key).toBe(false);
    }
  });
});

describe('routePlanRequestSchema never invents vehicle or trip-condition facts', () => {
  const geo = {
    origin: { latitude: 19.07, longitude: 72.87 },
    destination: { latitude: 18.52, longitude: 73.85 },
  };
  const conditions = { ambientTemperatureC: 28, hvacActive: true, payloadKg: 150 };

  it('leaves battery, SOC and consumption unknown when omitted', () => {
    const parsed = routePlanRequestSchema.parse({ ...geo, ...conditions });
    expect(parsed.batteryCapacityKwh).toBeUndefined();
    expect(parsed.currentSocPercent).toBeUndefined();
    expect(parsed.baseConsumptionKwhKm).toBeUndefined();
  });

  it('requires temperature, HVAC and payload', () => {
    for (const key of ['ambientTemperatureC', 'hvacActive', 'payloadKg'] as const) {
      const partial: Partial<typeof conditions> = { ...conditions };
      delete partial[key];
      expect(routePlanRequestSchema.safeParse({ ...geo, ...partial }).success, key).toBe(false);
    }
  });
});

describe('DayPlanSchema weather', () => {
  const day = {
    dayNumber: 1,
    date: '2026-10-10',
    theme: 't',
    summary: 's',
    distanceKm: 100,
    estimatedDriveTimeMinutes: 90,
    items: [],
  };

  it('accepts a day whose weather is unknown (weatherSummary omitted)', () => {
    expect(DayPlanSchema.safeParse(day).success).toBe(true);
  });

  it('still validates weather when present', () => {
    const weatherSummary = { condition: 'Rain', avgTempC: 22, maxRainProbabilityPercent: 80, rainWarning: true };
    expect(DayPlanSchema.safeParse({ ...day, weatherSummary }).success).toBe(true);
    expect(
      DayPlanSchema.safeParse({ ...day, weatherSummary: { ...weatherSummary, maxRainProbabilityPercent: 150 } }).success,
    ).toBe(false);
  });
});
