import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEMO_DATA_LABEL,
  PLACES_SOURCE_UNAVAILABLE,
  SAFETY_SOURCE_UNAVAILABLE,
  isSourceUnavailable,
  safetyScoreLabel,
} from './corridor-sources';

// R1-G4 (D1): unavailable places and safety data are stated as unavailable, demo seed data is labelled,
// and no card presents a safety score, verdict, verification or a place contact number.

describe('corridor source helpers', () => {
  it('recognises only the matching 503 source-unavailable error', () => {
    expect(isSourceUnavailable({ statusCode: 503, code: 'SAFETY_SOURCE_UNAVAILABLE' }, 'SAFETY_SOURCE_UNAVAILABLE')).toBe(true);
    expect(isSourceUnavailable({ statusCode: 503, code: 'PLACES_PROVIDER_UNAVAILABLE' }, 'SAFETY_SOURCE_UNAVAILABLE')).toBe(false);
    expect(isSourceUnavailable({ statusCode: 500, code: 'SAFETY_SOURCE_UNAVAILABLE' }, 'SAFETY_SOURCE_UNAVAILABLE')).toBe(false);
    expect(isSourceUnavailable(null, 'PLACES_PROVIDER_UNAVAILABLE')).toBe(false);
  });

  it('an unknown safety score is "Not available", never a number', () => {
    expect(safetyScoreLabel(null)).toBe('Not available');
    expect(safetyScoreLabel(undefined)).toBe('Not available');
  });

  it('the unavailable wording never implies safety or absence', () => {
    expect(SAFETY_SOURCE_UNAVAILABLE).toMatch(/not a statement that the route is safe or unsafe/);
    expect(PLACES_SOURCE_UNAVAILABLE).toMatch(/does not mean there are none/);
    expect(DEMO_DATA_LABEL).toMatch(/not verified/);
  });
});

describe('source guards (R1-G4)', () => {
  const srcDir = fileURLToPath(new URL('..', import.meta.url));
  const read = (rel: string) => readFileSync(join(srcDir, rel), 'utf8');

  it('the safety card shows no score, verdict, response time, place phone, opening hours or verification', () => {
    const card = read('components/safety/SafetyRadarBadge.tsx');
    expect(card).not.toMatch(
      /overallSafetyScore|safetyLevel|nightTravel|avgEmergencyResponseMinutes|haven\.phone|isOpen24Hours|hasCctv|verifiedReportsCount|Verified Safe|High Security Corridor|24\/7 Active|Verified Reports/
    );
    expect(card).toMatch(/isSourceUnavailable\(error, 'SAFETY_SOURCE_UNAVAILABLE'\)/);
    expect(card).toMatch(/DEMO_DATA_LABEL/);
    expect(card).toMatch(/href="tel:112"/);
  });

  it('the places card has an unavailable state and labels demo values; no "Verified"', () => {
    const card = read('components/route/CorridorPlacesCard.tsx');
    expect(card).not.toMatch(/>\s*Verified\s*</);
    expect(card).not.toMatch(/verified stops found|zero detour anxiety/);
    expect(card).toMatch(/isSourceUnavailable\(error, 'PLACES_PROVIDER_UNAVAILABLE'\)/);
    expect(card).toMatch(/DEMO_DATA_LABEL/);
    expect(card).toMatch(/· demo/);
  });

  it('the itinerary page shows no numeric safety score and labels demo corridor data', () => {
    const page = read('app/trips/[id]/page.tsx');
    expect(page).not.toMatch(/\{itinerary\.safetyScore\} \/ 100/);
    expect(page).toMatch(/safetyScoreLabel\(itinerary\.safetyScore\)/);
    expect(page).toMatch(/itinerary\.corridorDataOrigin === 'DEMO_SEED'/);
  });

  it('no frontend source claims verified safety or dials a place phone number', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
      }
    };
    walk(srcDir);
    const offenders = files.filter((f) =>
      /Verified Safe for|verified safe for|Verified Reports|tel:\$\{haven\.phone\}|nightTravelSafe/.test(readFileSync(f, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});
