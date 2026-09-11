import { describe, it, expect } from 'vitest';
import { aiPlanningService } from '../../services/ai-planning.service.js';
import { TripItineraryResponseSchema } from '@safarai/types';

describe('AiPlanningService & Weather-Aware Itinerary Engine (Phase 4A)', { timeout: 15000 }, () => {
  it('should synthesize a valid 2-day EV itinerary conforming to TripItineraryResponseSchema', async () => {
    const start = Date.now();

    const plan = await aiPlanningService.planItinerary({
      origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
      destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
      mode: 'EV',
      durationDays: 2,
      travelerCount: 2,
      budgetTier: 'BALANCED',
      dietaryPreferences: ['PURE_VEG'],
      interests: ['NATURE', 'FOOD'],
      batteryCapacityKwh: 40.5,
      startingSocPercent: 85,
    });

    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(10000); // Fast synthesis (network routing may add ~5s)

    // Validate 100% adherence to Zod schema
    const parseResult = TripItineraryResponseSchema.safeParse(plan);
    expect(parseResult.success).toBe(true);

    expect(plan.totalDays).toBe(2);
    expect(plan.days.length).toBe(2);
    expect(plan.mode).toBe('EV');
    expect(plan.totalDistanceKm).toBeGreaterThan(100);
    expect(plan.safetyScore).toBeGreaterThan(0);
    expect(plan.weatherOverview).toBeDefined();

    // Verify Day 1 structure
    const day1 = plan.days[0];
    expect(day1.dayNumber).toBe(1);
    expect(day1.items.length).toBeGreaterThanOrEqual(4);
    expect(day1.items.some((item) => item.type === 'DEPARTURE')).toBe(true);
    expect(day1.items.some((item) => item.type === 'FOOD_STOP')).toBe(true);
    expect(day1.items.some((item) => item.type === 'HOTEL_CHECKIN')).toBe(true);
  });

  it('should trigger dynamic rain-swap logic when high rain probability is detected along the corridor', async () => {
    // Mumbai to Pune passes through Western Ghats (Lonavala) where rain > 60%
    const plan = await aiPlanningService.planItinerary({
      origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
      destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
      mode: 'EV',
      durationDays: 1,
      travelerCount: 2,
      budgetTier: 'BALANCED',
      dietaryPreferences: ['LOCAL_FLAVORS'],
      interests: ['NATURE'],
    });

    const allItems = plan.days.flatMap((d) => d.items);
    const swappedItems = allItems.filter((i) => i.isSwapped === true || i.type === 'WEATHER_SWAP');

    // Should detect ghats rain and swap outdoor viewpoint
    expect(swappedItems.length).toBeGreaterThan(0);
    const swap = swappedItems[0];
    expect(swap.swapDetails).toBeDefined();
    expect(swap.swapDetails?.originalTitle).toBeDefined();
    expect(swap.swapDetails?.indoorAlternative).toBeDefined();
    expect(swap.swapDetails?.reason).toContain('precipitation');
    expect(swap.weather?.isAdverse).toBe(true);
  });

  it('should generate a 1-day single-day scenic trip ending with journey celebration arrival', async () => {
    const plan = await aiPlanningService.planItinerary({
      origin: { name: 'Delhi Connaught Place', latitude: 28.6304, longitude: 77.2177 },
      destination: { name: 'Agra Taj Mahal', latitude: 27.1751, longitude: 78.0421 },
      mode: 'PETROL',
      durationDays: 1,
      travelerCount: 4,
      budgetTier: 'LUXURY',
      dietaryPreferences: ['ALL'],
      interests: ['HERITAGE', 'FOOD'],
    });

    expect(plan.totalDays).toBe(1);
    expect(plan.days.length).toBe(1);
    expect(plan.mode).toBe('PETROL');

    const day1 = plan.days[0];
    const lastItem = day1.items[day1.items.length - 1];
    expect(lastItem.type).toBe('REST_STOP');
    expect(lastItem.title).toContain('Arrival');
  });

  it('should embed safety radar scam advisories into highway itinerary items', async () => {
    const plan = await aiPlanningService.planItinerary({
      origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
      destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
      mode: 'EV',
      durationDays: 2,
    });

    const itemsWithAdvisory = plan.days.flatMap((d) => d.items).filter((i) => Boolean(i.scamAdvisory));
    expect(itemsWithAdvisory.length).toBeGreaterThan(0);
    expect(itemsWithAdvisory[0].scamAdvisory).toContain('Tourist Advisory');
  });
});
