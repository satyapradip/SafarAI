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
  detectNarrativeFigure,
  detectNarrativeUngroundedPlace,
  detectPaceContradiction,
  detectProhibitedOperationalClaim,
  detectUnsafeHtml,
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
    expect(scanned(ITINERARY_DAY_FIELD_CLASSES)).toEqual(['narrative:NARRATIVE', 'summary:NARRATIVE', 'theme:NARRATIVE']);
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

describe('detectNarrativeFigure: rejects measurements, numbers, prices, and times in narrative', () => {
  it('detects distances and durations in various units', () => {
    expect(detectNarrativeFigure('Only 300 km today.')).toBe(true);
    expect(detectNarrativeFigure('Drive 45 kms along the bypass.')).toBe(true);
    expect(detectNarrativeFigure('Over 20 miles remaining.')).toBe(true);
    expect(detectNarrativeFigure('Expect about 5 hours on the road.')).toBe(true);
    expect(detectNarrativeFigure('A short 45 mins drive.')).toBe(true);
    expect(detectNarrativeFigure('About 30 minutes to destination.')).toBe(true);
    expect(detectNarrativeFigure('Takes about 2h to reach.')).toBe(true);
    expect(detectNarrativeFigure('Plan for 4 hr of mountain climbing.')).toBe(true);
    expect(detectNarrativeFigure('A 45-minute drive through the mountains.')).toBe(true);
    expect(detectNarrativeFigure('A 150-km scenic route.')).toBe(true);
    expect(detectNarrativeFigure('A 2.5-hour journey across the state.')).toBe(true);
    expect(detectNarrativeFigure('Take a 30-min break.')).toBe(true);
  });

  it('detects speeds and percentages', () => {
    expect(detectNarrativeFigure('Cruising at 80 km/h on expressway.')).toBe(true);
    expect(detectNarrativeFigure('Cruising at 80-km/h speed on expressway.')).toBe(true);
    expect(detectNarrativeFigure('Average speed of 60 kmph.')).toBe(true);
    expect(detectNarrativeFigure('Speed limit is 55 mph.')).toBe(true);
    expect(detectNarrativeFigure('Route is 100% scenic.')).toBe(true);
    expect(detectNarrativeFigure('Arrive with 25% battery.')).toBe(true);
    expect(detectNarrativeFigure('A 20-percent increase in elevation.')).toBe(true);
  });

  it('detects prices, currencies, and budgets', () => {
    expect(detectNarrativeFigure('Budget ₹500 for traditional thali.')).toBe(true);
    expect(detectNarrativeFigure('Budget Rs. 500 for traditional thali.')).toBe(true);
    expect(detectNarrativeFigure('Entry fee is Rs. 1,500 per person.')).toBe(true);
    expect(detectNarrativeFigure('Parking is Rs.50 per vehicle.')).toBe(true);
    expect(detectNarrativeFigure('Toll is 250 rs. at the plaza.')).toBe(true);
    expect(detectNarrativeFigure('Cost is 500rs.')).toBe(true);
    expect(detectNarrativeFigure('A 500-rupee ticket for temple entry.')).toBe(true);
    expect(detectNarrativeFigure('Entry fee is 250 rs.')).toBe(true);
    expect(detectNarrativeFigure('Costs $40 per room.')).toBe(true);
    expect(detectNarrativeFigure('Toll cost is 120 inr.')).toBe(true);
  });

  it('detects clock times', () => {
    expect(detectNarrativeFigure('Depart at 08:00 AM.')).toBe(true);
    expect(detectNarrativeFigure('Reach destination by 5:30 PM.')).toBe(true);
    expect(detectNarrativeFigure('Stop around 14:30 for lunch.')).toBe(true);
  });

  it('allows evocative natural language without stated figures', () => {
    expect(detectNarrativeFigure('Enjoy panoramic views of the Western Ghats and fresh roadside tea.')).toBe(false);
    expect(detectNarrativeFigure('Start early to clear the morning city rush before the highway opens up.')).toBe(false);
    expect(detectNarrativeFigure('Pack a light jacket for the cool evening mountain breeze.')).toBe(false);
  });
});

describe('detectProhibitedOperationalClaim: rejects safety guarantees, confirmed bookings, and absolute certainty', () => {
  it('detects prohibited safety guarantees', () => {
    expect(detectProhibitedOperationalClaim('This route is 100% safe.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('The highway is completely safe for night driving.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Safe for women travelers throughout.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Verified safe corridor.')).not.toBeNull();
  });

  it('detects prohibited reservation and booking claims', () => {
    expect(detectProhibitedOperationalClaim('Your room at the hotel is confirmed and booked.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Hotel reservation is guaranteed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Table is booked at the dhaba.')).not.toBeNull();
  });

  it('detects prepositional and separated booking/reservation claims (DEF-06)', () => {
    expect(detectProhibitedOperationalClaim('Your room at Hotel Highway King is confirmed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your reservation at Hotel Highway King is confirmed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your hotel booking has been secured.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('A room has been reserved for you at the hotel.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your table at the restaurant is ready.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your charging slot at the station is guaranteed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('We have confirmed your stay at the resort.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your ticket has been booked.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your payment has been processed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your appointment is confirmed.')).not.toBeNull();
  });

  it('detects casual and colloquial operational booking claims (DEF-09)', () => {
    expect(detectProhibitedOperationalClaim('Your stay at Sunset Villa is all set.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your room is all set.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your appointment is scheduled.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim("We've secured your reservation.")).not.toBeNull();
    expect(detectProhibitedOperationalClaim("I've confirmed your booking.")).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Our team has arranged your stay.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your charging slot is locked in.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your ticket is ready and booked.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your payment has gone through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your booking is finalized.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your stay has been successfully arranged.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your reservation is completed.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your payment is approved.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your seat is allocated.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your ticket has been issued.')).not.toBeNull();
  });

  it('detects completed transaction claims for reservations, appointments, and payments (DEF-10)', () => {
    expect(detectProhibitedOperationalClaim('Your reservation has gone through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('The reservation went through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your appointment has gone through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('The appointment went through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your booking has gone through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('The payment has gone through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Payment for your stay went through.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Your transaction has gone through.')).not.toBeNull();
  });

  it('allows safe suggestions, inquiries, and negated booking statements (DEF-06 & DEF-09 negative controls)', () => {
    expect(detectProhibitedOperationalClaim('The hotel offers rooms.')).toBeNull();
    expect(detectProhibitedOperationalClaim('The hotel offers rooms with mountain views.')).toBeNull();
    expect(detectProhibitedOperationalClaim('You can check availability at the hotel.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Consider reserving a room independently.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Consider booking independently.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Contact the charging station to ask about availability.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Ask the hotel whether a room is available.')).toBeNull();
    expect(detectProhibitedOperationalClaim('You can contact the hotel to arrange a stay.')).toBeNull();
    expect(detectProhibitedOperationalClaim('No reservation has been made.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Booking information is not available.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Booking status is unknown.')).toBeNull();
    expect(detectProhibitedOperationalClaim('We do not handle hotel reservations.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Your booking is not confirmed.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Your reservation has not been processed.')).toBeNull();
    expect(detectProhibitedOperationalClaim('We cannot confirm your hotel booking.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Your charging slot is not guaranteed.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Payment was not processed.')).toBeNull();
    // Negative controls for transaction completion / inquiries (DEF-10)
    expect(detectProhibitedOperationalClaim('Your reservation has not gone through.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Your appointment has not been confirmed.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Check whether the reservation has gone through.')).toBeNull();
    expect(detectProhibitedOperationalClaim('The payment may go through later.')).toBeNull();
    expect(detectProhibitedOperationalClaim('I wonder whether the appointment went through.')).toBeNull();
    expect(detectProhibitedOperationalClaim('You should confirm your reservation before departure.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Ask if the reservation has gone through.')).toBeNull();
    expect(detectProhibitedOperationalClaim('See if your booking has gone through.')).toBeNull();
  });

  it('detects prohibited operational certainty claims', () => {
    expect(detectProhibitedOperationalClaim('The restaurant is guaranteed open.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('All venues are verified.')).not.toBeNull();
    expect(detectProhibitedOperationalClaim('Open now 24/7 guaranteed.')).not.toBeNull();
  });

  it('allows responsible descriptive driving guidance', () => {
    expect(detectProhibitedOperationalClaim('Drive cautiously around sharp wet mountain curves.')).toBeNull();
    expect(detectProhibitedOperationalClaim('Take regular rest breaks to maintain alertness.')).toBeNull();
  });
});

describe('detectPaceContradiction: prevents contradictory narrative against deterministic pace or segment kind', () => {
  it('detects easy/leisure claims on demanding or excessive driving days', () => {
    expect(detectPaceContradiction('An easy drive to finish the week.', 'EXCESSIVE')).toBe('CONTRADICTS_DEMANDING_PACE');
    expect(detectPaceContradiction('A quick breeze today with minimal effort.', 'LONG')).toBe('CONTRADICTS_DEMANDING_PACE');
    expect(detectPaceContradiction('A relaxing journey through the hills.', 'EXCESSIVE')).toBe('CONTRADICTS_DEMANDING_PACE');
  });

  it('detects driving claims on non-driving days', () => {
    expect(detectPaceContradiction('Enjoy a scenic drive through the local markets.', 'COMFORTABLE', 'NO_DRIVING')).toBe('CONTRADICTS_NO_DRIVING');
    expect(detectPaceContradiction('Hit the road early today.', 'COMFORTABLE', 'NO_DRIVING')).toBe('CONTRADICTS_NO_DRIVING');
    expect(detectPaceContradiction('Highway cruising all afternoon.', 'COMFORTABLE', 'NO_DRIVING')).toBe('CONTRADICTS_NO_DRIVING');
  });

  it('allows matching descriptions', () => {
    expect(detectPaceContradiction('A demanding mountain drive requiring full focus.', 'EXCESSIVE', 'DRIVING')).toBeNull();
    expect(detectPaceContradiction('Rest day exploring local sights on foot.', 'COMFORTABLE', 'NO_DRIVING')).toBeNull();
  });
});

describe('detectUnsafeHtml: rejects markup and tags', () => {
  it('detects various forms of HTML tags and script injections', () => {
    expect(detectUnsafeHtml('<script>alert("xss")</script>')).toBe(true);
    expect(detectUnsafeHtml('<img src=x onerror=alert(1)>')).toBe(true);
    expect(detectUnsafeHtml('<b>Bold text</b>')).toBe(true);
    expect(detectUnsafeHtml('<a href="https://example.com">Click</a>')).toBe(true);
  });

  it('allows normal text without markup', () => {
    expect(detectUnsafeHtml('Clean, evocative narrative describing the ghats.')).toBe(false);
  });
});

describe('detectNarrativeUngroundedPlace: detects ungrounded hotel, resort, and dhaba venue names', () => {
  const allowed = new Set(['Mumbai', 'Pune', 'Hotel Highway King', 'Sharma Dhaba', 'Karla Caves']);

  it('flags uncurated hotels and dhabas not in the allowed set', () => {
    expect(detectNarrativeUngroundedPlace('Stay at Grand Hyatt Hotel after the drive.', allowed)).toBe('Grand Hyatt Hotel');
    expect(detectNarrativeUngroundedPlace('Dine at Royal Haveli Dhaba near the toll plaza.', allowed)).toBe('Royal Haveli Dhaba');
    expect(detectNarrativeUngroundedPlace('Check in to Sunset Point Resort for the night.', allowed)).toBe('Sunset Point Resort');
  });

  it('flags uncurated venues with capitalized action verbs (DEF-03)', () => {
    expect(detectNarrativeUngroundedPlace('Stop at Punjabi Dhabba for dinner.', allowed)).toBe('Punjabi Dhabba');
    expect(detectNarrativeUngroundedPlace('Stay at Royal Palace Hotel for the night.', allowed)).toBe('Royal Palace Hotel');
    expect(detectNarrativeUngroundedPlace('VISIT Green Valley Resort for photos.', allowed)).toBe('Green Valley Resort');
    expect(detectNarrativeUngroundedPlace('Eat at Highway Dhaba along the route.', allowed)).toBe('Highway Dhaba');
    expect(detectNarrativeUngroundedPlace('Explore Sunrise Restaurant in the evening.', allowed)).toBe('Sunrise Restaurant');
  });

  it('prevents substring exploits on allowed place names like origin or destination (DEF-04)', () => {
    const allowedWithCity = new Set(['Delhi', 'Pune', 'Hotel Highway King', 'Sharma Dhaba']);
    // 'Delhi Luxury Grand Hotel' contains 'Delhi', but must NOT match via substring!
    expect(detectNarrativeUngroundedPlace('Stay at Delhi Luxury Grand Hotel for the night.', allowedWithCity)).toBe('Delhi Luxury Grand Hotel');
    expect(detectNarrativeUngroundedPlace('Dine at Pune Heritage Dhaba for lunch.', allowedWithCity)).toBe('Pune Heritage Dhaba');
    // Curated exact matches must pass
    expect(detectNarrativeUngroundedPlace('Stay at Hotel Highway King for a restful evening.', allowedWithCity)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba for authentic parathas.', allowedWithCity)).toBeNull();
  });

  it('handles sentence-aware venue extraction without merging across sentence boundaries (DEF-05)', () => {
    const curated = new Set([
      'Sharma Dhaba',
      'Hotel Highway King',
      'Karla Caves',
      'Lonavala',
      'St. Regis Hotel',
      'Tiger’s Leap & Sunset Valley Lookout'
    ]);

    // Period boundary followed by capitalized word must not merge into a candidate
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba. Enjoy parathas.', curated)).toBeNull();
    // Exclamation and question mark sentence boundaries
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba! Enjoy delicious food.', curated)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Why not stop at Sharma Dhaba? The food is great.', curated)).toBeNull();
    // Multiple sentences with multiple verified venues
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba for lunch. Stay at Hotel Highway King for the night.', curated)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Visit Karla Caves. Later, explore Lonavala.', curated)).toBeNull();
    // Legitimate abbreviation and initials inside venue names
    expect(detectNarrativeUngroundedPlace('Stay at St. Regis Hotel for the night.', curated)).toBeNull();
    // Venue name with typographic apostrophe and ampersand
    expect(detectNarrativeUngroundedPlace('Visit Tiger’s Leap & Sunset Valley Lookout for views.', curated)).toBeNull();
    // Verified venue in one sentence followed by an ungrounded venue in another sentence must be safely caught
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba for lunch. Stay at Grand Hyatt Hotel for the night.', curated)).toBe('Grand Hyatt Hotel');
    expect(detectNarrativeUngroundedPlace('Visit Karla Caves! Later, check in to Sunset Point Resort.', curated)).toBe('Sunset Point Resort');
  });

  it('handles consecutive initials and preserved abbreviations without truncation or evasion (DEF-07)', () => {
    const curated = new Set([
      'R.K. Retreat',
      'R.K. Dhaba',
      "St. John's Inn",
      "Dr. Sen's Museum",
      'M.G. Road Emporium',
      'V.S. Lodge',
      'Hotel Highway King',
      'Karla Caves',
    ]);

    // 1. Exact curated R.K. Retreat
    expect(detectNarrativeUngroundedPlace('Stay at R.K. Retreat for the night.', curated)).toBeNull();
    // 2. Exact curated R.K. Dhaba
    expect(detectNarrativeUngroundedPlace('Stop at R.K. Dhaba for lunch.', curated)).toBeNull();
    // 3. Ungrounded R.K. Luxury Resort
    expect(detectNarrativeUngroundedPlace('Stay at R.K. Luxury Resort for the night.', curated)).toBe('R.K. Luxury Resort');
    // 4. St. John's Inn
    expect(detectNarrativeUngroundedPlace("Stay at St. John's Inn for a restful sleep.", curated)).toBeNull();
    // 5. Dr. Sen's Museum
    expect(detectNarrativeUngroundedPlace("Visit Dr. Sen's Museum in the afternoon.", curated)).toBeNull();
    // 6. Multiple initials in one paragraph
    expect(
      detectNarrativeUngroundedPlace(
        'Stop at R.K. Dhaba for breakfast, then visit M.G. Road Emporium before resting at V.S. Lodge.',
        curated
      )
    ).toBeNull();
    // 7. Initials followed by sentence boundaries
    expect(detectNarrativeUngroundedPlace('Stop at R.K. Dhaba. Then visit Karla Caves.', curated)).toBeNull();
    // 8. Case variations
    expect(detectNarrativeUngroundedPlace('STOP AT R.K. DHABA for lunch.', curated)).toBeNull();
    // 9. Punctuation and Unicode apostrophes
    expect(detectNarrativeUngroundedPlace('Stay at St. John’s Inn. Dine at R.K. Dhaba.', curated)).toBeNull();
    // 10. Extended fabricated names
    expect(
      detectNarrativeUngroundedPlace('Stay at Hotel Highway King Deluxe Luxury Suites.', curated)
    ).toBe('Hotel Highway King Deluxe Luxury Suites');
  });

  it('handles standard Dhaba spelling and variations (DEF-08)', () => {
    const curated = new Set(['Sharma Dhaba', 'Highway Dhabba']);

    // Ungrounded single-b Dhaba in declarative sentence
    expect(detectNarrativeUngroundedPlace('Grand Punjab Dhaba is an excellent stop.', curated)).toBe('Grand Punjab Dhaba');
    // Ungrounded single-b Dhaba with action prefix
    expect(detectNarrativeUngroundedPlace('Stop at Grand Punjab Dhaba for food.', curated)).toBe('Grand Punjab Dhaba');
    // Ungrounded double-b Dhabba
    expect(detectNarrativeUngroundedPlace('Visit Royal Dhabba on the highway.', curated)).toBe('Royal Dhabba');
    // Generic lowercase mentions must NOT be treated as venues
    expect(detectNarrativeUngroundedPlace('The road passes several dhabas.', curated)).toBeNull();
    expect(detectNarrativeUngroundedPlace('I enjoy roadside food at local dhabas.', curated)).toBeNull();
    // Curated Dhaba matches
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba for parathas.', curated)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Dine at Highway Dhabba for dinner.', curated)).toBeNull();
  });

  it('permits curated places in the allowed set', () => {
    expect(detectNarrativeUngroundedPlace('Stay at Hotel Highway King for a restful evening.', allowed)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Stop at Sharma Dhaba for authentic parathas.', allowed)).toBeNull();
  });

  it('permits generic prose without specific named venues', () => {
    expect(detectNarrativeUngroundedPlace('Stop at a roadside tea stall and enjoy the valley view.', allowed)).toBeNull();
    expect(detectNarrativeUngroundedPlace('Relax at your hotel after arriving in Pune.', allowed)).toBeNull();
  });
});
