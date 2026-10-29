import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// R1-G6: the route planner must never record a planned route as a completed trip. The only trip store is
// the legacy completed-trip log (DEC-045), so the former "Save Trip Plan" wrote planned estimates (energy,
// a ₹18/kWh cost, a ₹8.5/km ICE baseline, 120 g/km CO2) as reported completion facts.

const planner = readFileSync(
  join(fileURLToPath(new URL('..', import.meta.url)), 'app/(dashboard)/routes/planner/page.tsx'),
  'utf8'
);

describe('route planner: no plan is stored as a completed trip', () => {
  it('makes no POST /trips call and builds no estimated trip-log metrics', () => {
    expect(planner).not.toMatch(/apiClient\(\s*['"`]\/trips['"`]/);
    expect(planner).not.toMatch(/saveTripMutation|costIncurred|iceCostBaseline|co2SavedKg|energyUsedKwh/);
    expect(planner).not.toMatch(/\* 18\.0|\* 8\.5|\* 0\.12/);
  });

  it('says plainly that saving a plan is not available', () => {
    expect(planner).toMatch(/Save Plan \(not available yet\)/);
    expect(planner).toMatch(/a plan is never recorded as a completed trip/);
    expect(planner).not.toMatch(/start real-time telemetry tracking/);
  });
});
