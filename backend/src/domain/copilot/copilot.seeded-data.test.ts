import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { config } from '../../config/index.js';
import { copilotService } from '../../services/copilot.service.js';
import { safetyService } from '../../services/safety.service.js';
import { NATIONAL_EMERGENCY_HELPLINES } from '../../db/seed-safety.js';

// Traveler chat excludes demonstration records even when the HUD explicitly enables them.
const SEEDED_CORRIDOR = { latitude: 18.7845, longitude: 73.3752 }; // Mumbai-Pune seed records nearby
const NO_RECORDS = { latitude: -45.0, longitude: -140.0 }; // open ocean: no seed records

const ask = (query: string, currentLocation: { latitude: number; longitude: number }, language: 'en' | 'hi' = 'en') =>
  copilotService.processQuery({ query, language, currentLocation, vehicleMode: 'EV' });

describe('R1-E: Copilot presents seeded records honestly', () => {
  // R1-G4 (D1): seed records are used only in explicit demo mode, and are labelled demo there.
  const configuredDemoMode = config.DEMO_MODE;
  beforeEach(() => {
    config.DEMO_MODE = true;
  });
  afterEach(() => {
    config.DEMO_MODE = configuredDemoMode;
  });

  it.each([SEEDED_CORRIDOR, NO_RECORDS])('does not give sample stops or safety assurances', async location => {
    for (const question of ['Where is the nearest restroom?', 'Any veg dhaba nearby?', 'Any scam warnings here?']) {
      const result = await ask(question, location);
      expect(result.answer).toMatch(/no verified.+safety/i);
      expect(result.actionType).toBe('NONE');
      expect(result.audioText).not.toMatch(/toll plaza|area is safe|next dhaba/i);
    }
    expect((await ask('शौचालय कहाँ है?',location,'hi')).answer).toContain('सत्यापित रिपोर्ट उपलब्ध नहीं');
  });

  it('the HUD context never surfaces unsourced seed phone numbers', async () => {
    const context = await copilotService.getCorridorContext(SEEDED_CORRIDOR, 'EV', 55);
    const seededPhones = safetyService
      .getCorridorSafetyReport({ originLat: 18.68, originLng: 73.27, destLat: 18.88, destLng: 73.47, maxDetourKm: 20 })
      .safeHavens.map((h) => h.phone)
      .filter(Boolean);

    expect(context.safeHavens.every((h) => h.phone === undefined)).toBe(true);
    for (const phone of seededPhones) expect(JSON.stringify(context)).not.toContain(String(phone));
  });

  it('helpline descriptions make no availability or dispatch claims', () => {
    for (const h of NATIONAL_EMERGENCY_HELPLINES) {
      expect(`${h.name} ${h.description}`).not.toMatch(/24\/7|fast|dispatch|towing|trauma|guarantee|verified/i);
    }
  });
});
