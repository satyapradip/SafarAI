import { describe, it, expect } from 'vitest';
import {
  DayPlanSchema,
  ItineraryItemSchema,
  TripItineraryResponseSchema,
  type ItineraryChargingNotice,
  type ItineraryItemDto,
  type TripItineraryResponse,
} from '@safarai/types';
import {
  ITINERARY_DAY_FIELD_CLASSES,
  ITINERARY_ITEM_FIELD_CLASSES,
  ITINERARY_RESPONSE_FIELD_CLASSES,
  allowedNarrativeChargingClaims,
  detectChargingClaims,
  itineraryNarrativeChargingIssues,
  type NarrativeChargingClaim,
} from './itinerary-narrative-boundary.js';
import { SCAM_ALERTS_SEED } from '../../db/seed-safety.js';
import { HIGHWAY_PLACES_SEED } from '../../db/seed-places.js';

/** B6 (DEC-055): the narrative charging guard finds meaningful charging claims, not words. */

const claimsIn = (text: string, mode: 'NARRATIVE' | 'IDENTIFIER' = 'NARRATIVE') => detectChargingClaims(text, mode);
const categoriesIn = (text: string, mode: 'NARRATIVE' | 'IDENTIFIER' = 'NARRATIVE') =>
  [...new Set(claimsIn(text, mode).map((c) => c.category))].sort();

describe('detectChargingClaims: plan §8 examples', () => {
  const mustReject: { text: string; mode?: 'IDENTIFIER'; category: NarrativeChargingClaim }[] = [
    { text: 'Stop at the Tata Power charging station near Lonavala.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'The dhaba has a 60 kW CCS2 charger.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Your battery will be at 35% when you arrive.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Recharge the car here before the ghats.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Chargers are usually available here.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'You can reserve a charging slot.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Charging costs about ₹18 per kWh.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'No charging needed for this trip.', category: 'CHARGING_NOT_NEEDED' },
    { text: 'Easily done on a single charge.', category: 'CHARGING_NOT_NEEDED' },
    { text: 'State of charge stays above 20%.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Plenty of battery range left, about 180 km.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'The CHAdeMO point is free right now.', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Enough charge for the whole EV trip.', category: 'CHARGING_NOT_NEEDED' },
    { text: 'FAST_CHARGER', mode: 'IDENTIFIER', category: 'CHARGER_OR_BATTERY_FACT' },
    { text: 'Statiq EV Charging Hub', mode: 'IDENTIFIER', category: 'CHARGER_OR_BATTERY_FACT' },
  ];
  for (const { text, mode, category } of mustReject) {
    it(`rejects ${mode === 'IDENTIFIER' ? 'identifier' : 'narrative'}: "${text}"`, () => {
      expect(categoriesIn(text, mode ?? 'NARRATIVE')).toContain(category);
    });
  }

  const fastagAlert = SCAM_ALERTS_SEED.find((a) => a.id === 'scam-04')!;
  const mustRemainValid: { text: string; mode?: 'IDENTIFIER' }[] = [
    // The real seed safety alert, exactly as the heuristic planner composes it.
    { text: `⚠️ Tourist Advisory: ${fastagAlert.title}. Avoidance Tip: ${fastagAlert.howToAvoid}` },
    { text: 'Recharge with a cup of cutting chai.' },
    { text: 'Entry is free of charge.' },
    { text: 'The Sahyadri range is visible from the viewpoint.' },
    { text: 'A wide range of vegetarian thalis.' },
    { text: 'Lonavala railway station is 2 km away.' },
    { text: 'Enjoy a relaxed drive; driving time is about 3 hours.' },
    { text: 'Bring a phone charger for the long drive.' },
    { text: 'A cover charge applies after 8 pm.' },
    { text: 'The staff are in charge of parking.' },
    { text: 'Energy-packed breakfast stop.' },
    { text: 'Ride the battery-powered toy train.' },
    { text: 'Power Plaza Food Court', mode: 'IDENTIFIER' },
    { text: 'Station Road Dhaba', mode: 'IDENTIFIER' },
    { text: 'Mumbai to Pune Electric Odyssey' },
    { text: 'Rain is likely (80% chance) along the corridor; check conditions before visiting this outdoor stop.' },
    { text: 'Mumbai to Pune Electric Odyssey: 150 km through the Sahyadri range.' },
  ];
  for (const { text, mode } of mustRemainValid) {
    it(`keeps ${mode === 'IDENTIFIER' ? 'identifier' : 'narrative'}: "${text.slice(0, 70)}"`, () => {
      expect(claimsIn(text, mode ?? 'NARRATIVE')).toEqual([]);
    });
  }
});

describe('detectChargingClaims: rules', () => {
  const ruleOf = (text: string, mode: 'NARRATIVE' | 'IDENTIFIER' = 'NARRATIVE') => claimsIn(text, mode).map((c) => c.rule);

  it('S1: each connector standard is a strong signal, with or without a hyphen', () => {
    for (const text of ['CCS2 only', 'a CCS-2 socket', 'CHAdeMO', 'Type 2 socket', 'Type-2 socket', 'GB/T plug', 'Bharat DC-001', 'Bharat AC 001']) {
      expect(ruleOf(text), text).toContain('S1_CONNECTOR');
    }
  });

  it('S2: charging infrastructure', () => {
    for (const text of ['an EV charger', 'EV-charging here', 'charging stations nearby', 'a charging point', 'the charging hub', 'a fast charger', 'fast-charging bay', 'DC charging', 'ultra-fast charging']) {
      expect(ruleOf(text), text).toContain('S2_INFRASTRUCTURE');
    }
  });

  it('S3: state of charge and SOC', () => {
    expect(ruleOf('state of charge')).toContain('S3_SOC');
    expect(ruleOf('SOC drops on the climb')).toContain('S3_SOC');
  });

  it('S4: charging the vehicle', () => {
    for (const text of ['charge the EV', 'recharging your car', 'charge the battery', 'a top-up of the battery', 'plug in your car']) {
      expect(ruleOf(text), text).toContain('S4_CHARGE_VEHICLE');
    }
  });

  it('S5: charging-need statements, the negative form never doubling as the positive one', () => {
    for (const text of ['no need to charge', "doesn't need recharging", 'doesn’t need to charge', 'without any charging', 'without stopping to charge', 'charging is not necessary', 'on a single charge']) {
      expect(categoriesIn(text), text).toEqual(['CHARGING_NOT_NEEDED']);
    }
    for (const text of ['charging is required on this route', 'you need to charge', 'you must recharge']) {
      expect(categoriesIn(text), text).toEqual(['CHARGING_NEEDED']);
    }
  });

  it('a generic charging stop is a stop reference', () => {
    expect(categoriesIn('Day 1 includes a charging stop.')).toEqual(['CHARGING_STOP_REFERENCE']);
    expect(categoriesIn('Take a charging break.')).toEqual(['CHARGING_STOP_REFERENCE']);
  });

  it('C1: a charger with availability, reservation or price, in the same sentence only', () => {
    for (const text of ['Chargers are available', 'book a charger', 'the charger price is high', 'two charge points are occupied', 'charger costs ₹200']) {
      expect(ruleOf(text), text).toContain('C1_CHARGER_STATUS');
    }
    expect(claimsIn('Bring a charger. Parking is free.')).toEqual([]);
  });

  it('C2: charger power or energy with charging', () => {
    expect(ruleOf('charging at 60 kW')).toContain('C2_POWER_ENERGY');
    expect(ruleOf('about 22 kWh charged')).toContain('C2_POWER_ENERGY');
    expect(ruleOf('charging is ₹18 per kWh')).toContain('C2_POWER_ENERGY');
    // A power figure alone, or "charging" in an unrelated sense, is not a claim.
    expect(claimsIn('A 150 kW motor.')).toEqual([]);
    expect(claimsIn('They are charging ₹50 for entry.')).toEqual([]);
  });

  it('C3: a battery or charge percentage', () => {
    expect(ruleOf('battery at 40%')).toContain('C3_BATTERY_PERCENT');
    expect(ruleOf('40% battery left')).toContain('C3_BATTERY_PERCENT');
    expect(ruleOf('arrive with 25% charge')).toContain('C3_BATTERY_PERCENT');
    expect(ruleOf('Your EV will have about 30% left at Lonavala.')).toContain('C3_BATTERY_PERCENT');
    expect(claimsIn('A 20% discount on thalis.')).toEqual([]);
  });

  it('C4: a battery range in kilometres', () => {
    expect(ruleOf('remaining range of 120 km')).toContain('C4_BATTERY_RANGE');
    expect(ruleOf('about 90 km of range left')).toContain('C4_BATTERY_RANGE');
    expect(claimsIn('Within driving range of Pune, 150 km away.')).toEqual([]);
  });

  it('C5: enough charge, or enough range with battery or EV context', () => {
    expect(categoriesIn('There is enough charge to reach Pune.')).toEqual(['CHARGING_NOT_NEEDED']);
    expect(categoriesIn('You will arrive with plenty of charge.')).toEqual(['CHARGING_NOT_NEEDED']);
    expect(categoriesIn('The battery has sufficient range.')).toEqual(['CHARGING_NOT_NEEDED']);
    expect(claimsIn('Sufficient range of snacks on board.')).toEqual([]);
  });

  it('C6: an EV station, point or hub (adjacent words only)', () => {
    expect(ruleOf('the nearest EV station')).toContain('C6_EV_STATION');
    expect(ruleOf('an electric vehicle charging point')).not.toEqual([]);
    expect(claimsIn('Electric Odyssey: the railway station is near the hub.')).toEqual([]);
  });

  it('weak words alone are never claims', () => {
    for (const text of ['battery', 'range', 'driving', 'energy', 'station', 'power', 'charger', 'charge', 'recharge', 'plug', 'fast', 'electric', 'EV', '60 kW', '40%', 'top up', 'Electric Odyssey']) {
      expect(claimsIn(text), text).toEqual([]);
    }
  });

  it('exclusions are not charging', () => {
    for (const text of ['free of charge', 'service charge', 'cover charges', 'in charge of tickets', 'entry is charged at ₹50', 'recharge your FASTag', 'recharge the phone', 'recharge yourself', 'a USB charging point', 'mobile charging point', 'phone chargers']) {
      expect(claimsIn(text), text).toEqual([]);
    }
  });

  it('identifiers use strong signals only (combinations are not applied to short labels)', () => {
    expect(claimsIn('Chargers Available Dhaba', 'IDENTIFIER')).toEqual([]);
    expect(claimsIn('Chargers are available here.')).not.toEqual([]);
    expect(ruleOf('EV_CHARGING', 'IDENTIFIER')).toContain('S2_INFRASTRUCTURE');
    expect(ruleOf('CCS2-Plaza', 'IDENTIFIER')).toContain('S1_CONNECTOR');
  });

  it('masks the given phrases (the user\'s origin and destination) before scanning', () => {
    expect(detectChargingClaims('Depart from EV Charging Hub Colony at 7 am.', 'NARRATIVE', ['EV Charging Hub Colony'])).toEqual([]);
    expect(detectChargingClaims('Depart from EV Charging Hub Colony at 7 am.', 'NARRATIVE')).not.toEqual([]);
  });

  it('keeps decimals inside one sentence', () => {
    expect(ruleOf('charging at 7.4 kW')).toContain('C2_POWER_ENERGY');
  });
});

describe('allowedNarrativeChargingClaims', () => {
  const notice = (n: Partial<ItineraryChargingNotice>): ItineraryChargingNotice => ({
    sectionStatus: 'READY',
    outcome: 'COMPATIBILITY_UNKNOWN',
    issueCode: null,
    chargingRequirement: 'REQUIRED',
    vehicleInputsConfirmed: true,
    ...n,
  });
  const rows: { name: string; n: Partial<ItineraryChargingNotice>; confirmed: NarrativeChargingClaim[] }[] = [
    { name: 'not required', n: { outcome: 'NOT_REQUIRED', chargingRequirement: 'NOT_REQUIRED' }, confirmed: ['CHARGING_NOT_NEEDED'] },
    { name: 'stops planned', n: { outcome: 'STOPS_PLANNED' }, confirmed: ['CHARGING_NEEDED', 'CHARGING_STOP_REFERENCE'] },
    { name: 'compatibility unknown', n: { outcome: 'COMPATIBILITY_UNKNOWN' }, confirmed: ['CHARGING_NEEDED'] },
    { name: 'no compatible station', n: { outcome: 'NO_COMPATIBLE_REACHABLE_STATION' }, confirmed: ['CHARGING_NEEDED'] },
    { name: 'stale stops planned', n: { sectionStatus: 'STALE', outcome: 'STOPS_PLANNED' }, confirmed: ['CHARGING_NEEDED', 'CHARGING_STOP_REFERENCE'] },
    { name: 'station query failed', n: { sectionStatus: 'FAILED', outcome: null, issueCode: 'CHARGER_DATA_UNAVAILABLE' }, confirmed: ['CHARGING_NEEDED'] },
    { name: 'engine error', n: { sectionStatus: 'FAILED', outcome: null, issueCode: 'ENGINE_ERROR' }, confirmed: [] },
    { name: 'terrain not modelled', n: { sectionStatus: 'UNAVAILABLE', outcome: null, issueCode: 'DEPENDENCY_UNAVAILABLE', chargingRequirement: 'UNKNOWN' }, confirmed: [] },
  ];

  for (const row of rows) {
    it(`${row.name}: confirmed allows [${row.confirmed.join(', ')}]; unconfirmed allows nothing`, () => {
      expect([...allowedNarrativeChargingClaims(notice(row.n))].sort()).toEqual([...row.confirmed].sort());
      expect([...allowedNarrativeChargingClaims(notice({ ...row.n, vehicleInputsConfirmed: false }))]).toEqual([]);
    });
  }

  it('non-EV allows nothing', () => {
    expect(
      [...allowedNarrativeChargingClaims({ sectionStatus: 'NOT_APPLICABLE', outcome: null, issueCode: 'NON_EV_MODE', chargingRequirement: null, vehicleInputsConfirmed: null })]
    ).toEqual([]);
  });

  it('never allows a charger or battery fact', () => {
    for (const row of rows) expect(allowedNarrativeChargingClaims(notice(row.n)).has('CHARGER_OR_BATTERY_FACT')).toBe(false);
  });
});

describe('itineraryNarrativeChargingIssues', () => {
  const UNCONFIRMED: ItineraryChargingNotice = {
    sectionStatus: 'READY',
    outcome: 'COMPATIBILITY_UNKNOWN',
    issueCode: null,
    chargingRequirement: 'REQUIRED',
    vehicleInputsConfirmed: false,
  };
  const item = (overrides: Partial<ItineraryItemDto> = {}): ItineraryItemDto => ({
    id: 'item-1',
    timeSlot: '09:00 AM - 10:00 AM',
    type: 'FOOD_STOP',
    title: 'Lunch stop',
    description: 'A family dhaba.',
    locationName: 'Highway Dhaba',
    coordinates: { latitude: 18.9, longitude: 73.2 },
    durationMinutes: 60,
    estimatedCost: null,
    ...overrides,
  });
  const itinerary = (overrides: Partial<TripItineraryResponse> = {}, items: ItineraryItemDto[] = [item()]): TripItineraryResponse =>
    ({
      title: 'Mumbai to Pune Electric Odyssey',
      mode: 'EV',
      originName: 'Mumbai BKC',
      destinationName: 'Pune Hinjewadi',
      totalDays: 1,
      totalDistanceKm: 150,
      totalDurationMinutes: 150,
      totalEstimatedCost: 0,
      safetyScore: 80,
      weatherOverview: 'Weather data unavailable',
      turnByTurnManeuvers: [],
      days: [{ dayNumber: 1, date: '2026-11-02', theme: 'Day 1: on the road', summary: 'About 150 km of driving.', distanceKm: 150, estimatedDriveTimeMinutes: 150, items }],
      routeGeometry: { type: 'LineString', coordinates: [] },
      ...overrides,
    }) as unknown as TripItineraryResponse;
  const claim = 'Stop at the charging station.';

  it('an itinerary without charging claims has no issues', () => {
    expect(itineraryNarrativeChargingIssues(itinerary(), UNCONFIRMED)).toEqual([]);
  });

  it('reports a claim in each scanned field, with its path', () => {
    const cases: { it: TripItineraryResponse; path: string }[] = [{ it: itinerary({ title: claim }), path: 'title' }];
    const day = (patch: Record<string, string>) => itinerary({ days: [{ ...itinerary().days[0], ...patch }] });
    cases.push({ it: day({ theme: claim }), path: 'days[0].theme' });
    cases.push({ it: day({ summary: claim }), path: 'days[0].summary' });
    for (const field of ['title', 'description', 'scamAdvisory', 'locationName'] as const) {
      const value = field === 'locationName' ? 'Statiq EV Charging Hub' : claim;
      cases.push({ it: itinerary({}, [item({ [field]: value })]), path: `days[0].items[0].${field}` });
    }
    cases.push({ it: itinerary({}, [item({ amenities: ['PARKING', 'FAST_CHARGER'] })]), path: 'days[0].items[0].amenities[1]' });

    for (const c of cases) {
      const issues = itineraryNarrativeChargingIssues(c.it, UNCONFIRMED);
      expect(issues.map((i) => i.path), c.path).toEqual([c.path]);
    }
  });

  it('never scans FACT fields: timeSlot, weather overview, maneuvers, ids', () => {
    const plan = itinerary(
      {
        weatherOverview: 'Charging station weather report',
        turnByTurnManeuvers: [{ instruction: 'Turn left at the EV charging station', maneuverType: 'TURN_LEFT', distanceMeters: 100, roadName: 'Charging Station Road' }],
      },
      [item({ id: 'ev-charging-1', timeSlot: 'charging station 10:00 AM' })]
    );
    expect(itineraryNarrativeChargingIssues(plan, UNCONFIRMED)).toEqual([]);
  });

  it('never scans a CHARGING_STOP item (rebuilt from the deterministic stop, or rejected outright)', () => {
    const stop = item({ type: 'CHARGING_STOP', title: '⚡ Charging stop at Fixture Station', description: 'Fixture Network · CCS2', locationName: 'Fixture Station', amenities: ['EV_CHARGING'] });
    expect(itineraryNarrativeChargingIssues(itinerary({}, [stop]), UNCONFIRMED)).toEqual([]);
  });

  it('masks the itinerary\'s own origin and destination names', () => {
    const plan = itinerary({ originName: 'EV Charging Hub Colony' }, [item({ title: 'Morning departure from EV Charging Hub Colony' })]);
    expect(itineraryNarrativeChargingIssues(plan, UNCONFIRMED)).toEqual([]);
  });

  it('allows a statement the confirmed notice supports, and reports the same one when unconfirmed', () => {
    const notRequired: ItineraryChargingNotice = { ...UNCONFIRMED, outcome: 'NOT_REQUIRED', chargingRequirement: 'NOT_REQUIRED', vehicleInputsConfirmed: true };
    const plan = itinerary({}, [item({ description: 'No charging needed on this short run.' })]);
    expect(itineraryNarrativeChargingIssues(plan, notRequired)).toEqual([]);
    expect(itineraryNarrativeChargingIssues(plan, { ...notRequired, vehicleInputsConfirmed: false })).toEqual([
      { path: 'days[0].items[0].description', category: 'CHARGING_NOT_NEEDED', rule: 'S5_NOT_NEEDED' },
    ]);
    // A charger fact is reported even under a confirmed notice.
    const fact = itinerary({}, [item({ description: 'The 60 kW CCS2 charger is free.' })]);
    expect(itineraryNarrativeChargingIssues(fact, notRequired).length).toBeGreaterThan(0);
  });

  it('real seed places: no names or non-withheld descriptions trigger the guard', () => {
    for (const place of HIGHWAY_PLACES_SEED) {
      expect(claimsIn(place.name, 'IDENTIFIER'), place.name).toEqual([]);
      const claimsCharger = place.hasEvCharger === true || place.amenities.includes('EV_CHARGING');
      // Charger-claiming descriptions are withheld at runtime (DEC-053) and never reach narrative.
      if (!claimsCharger && place.description) expect(claimsIn(place.description), place.name).toEqual([]);
    }
  });

  it('real seed safety alerts: no advisory triggers the guard', () => {
    for (const alert of SCAM_ALERTS_SEED) {
      expect(claimsIn(`⚠️ Tourist Advisory: ${alert.title}. Avoidance Tip: ${alert.howToAvoid}`), alert.id).toEqual([]);
    }
  });
});

describe('field classification covers every itinerary field', () => {
  it('response, day and item classifications match the schemas exactly', () => {
    expect(Object.keys(ITINERARY_RESPONSE_FIELD_CLASSES).sort()).toEqual(Object.keys(TripItineraryResponseSchema.shape).sort());
    expect(Object.keys(ITINERARY_DAY_FIELD_CLASSES).sort()).toEqual(Object.keys(DayPlanSchema.shape).sort());
    expect(Object.keys(ITINERARY_ITEM_FIELD_CLASSES).sort()).toEqual(Object.keys(ItineraryItemSchema.shape).sort());
  });

  it('scans exactly the planned narrative and identifier fields', () => {
    const scanned = (classes: Record<string, string>) =>
      Object.entries(classes)
        .filter(([, c]) => c === 'NARRATIVE' || c === 'IDENTIFIER')
        .map(([f, c]) => `${f}:${c}`)
        .sort();
    expect(scanned(ITINERARY_RESPONSE_FIELD_CLASSES)).toEqual(['title:NARRATIVE']);
    expect(scanned(ITINERARY_DAY_FIELD_CLASSES)).toEqual(['summary:NARRATIVE', 'theme:NARRATIVE']);
    expect(scanned(ITINERARY_ITEM_FIELD_CLASSES)).toEqual([
      'amenities:IDENTIFIER',
      'description:NARRATIVE',
      'locationName:IDENTIFIER',
      'scamAdvisory:NARRATIVE',
      'title:NARRATIVE',
    ]);
    expect(ITINERARY_ITEM_FIELD_CLASSES.timeSlot).toBe('FACT');
    expect(ITINERARY_RESPONSE_FIELD_CLASSES.originName).toBe('REQUEST_IDENTIFIER');
  });
});
