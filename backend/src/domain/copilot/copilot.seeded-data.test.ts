import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { config } from '../../config/index.js';
import { copilotService } from '../../services/copilot.service.js';
import { safetyService } from '../../services/safety.service.js';
import { NATIONAL_EMERGENCY_HELPLINES } from '../../db/seed-safety.js';

// R1-E: Copilot reads static seed records (db/seed-places.ts, db/seed-safety.ts) with no provenance or
// freshness (DOCS/DATA-SOURCES.md §1). The deterministic answers must present them as curated records,
// never as live, verified or current facts, and must never turn missing records into an assurance.
// GEMINI_API_KEY is blank in tests (vitest.config.ts), so the deterministic engine answers.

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

  it('a restroom answer from a seed record is labelled curated and not verified; no cleanliness claim', async () => {
    const res = await ask('Where is the nearest restroom?', SEEDED_CORRIDOR);

    expect(res.answer).toMatch(/curated demo records/);
    expect(res.answer).toMatch(/demo data, not live or verified/);
    expect(res.answer).not.toMatch(/clean restroom|nearest clean/i);
  });

  it('without records there is no invented "next toll plaza" advice', async () => {
    const en = await ask('Where is the nearest restroom?', NO_RECORDS);
    const hi = await ask('शौचालय कहाँ है?', NO_RECORDS, 'hi');

    expect(en.answer).toBe('SafarAI has no restroom records for this area.');
    expect(`${en.answer} ${en.audioText}`).not.toMatch(/toll plaza/i);
    expect(`${hi.answer} ${hi.audioText}`).not.toMatch(/टोल प्लाज़ा/);
  });

  it('seeded advisories are never called "active"', async () => {
    const res = await ask('Any scam warnings here?', SEEDED_CORRIDOR);

    expect(res.answer).not.toMatch(/active advisories/i);
    if (res.actionType === 'SAFETY_ALERT') expect(res.answer).toMatch(/curated demo advisory records .*demo data, not live/);
  });

  it('no advisory records is stated as unknown, never as "safe" or "no active advisories"', async () => {
    const res = await ask('Is this area safe? Any scam warnings?', NO_RECORDS);

    expect(res.answer).toBe('SafarAI has no advisory records for this area. This does not mean the area is safe.');
    expect(res.answer).not.toMatch(/no active/i);
  });

  it('food answers label records as curated and not live; none is "verified"', async () => {
    const found = await ask('Any veg dhaba nearby?', SEEDED_CORRIDOR);
    const none = await ask('Any veg dhaba nearby?', NO_RECORDS);

    if (found.actionType === 'SHOW_PLACES') expect(found.answer).toMatch(/curated demo records \(demo data, not live or verified\)/);
    expect(none.answer).toBe('SafarAI has no food stop records for this area.');
    expect(`${found.answer} ${none.answer}`).not.toMatch(/verified dhaba/i);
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
