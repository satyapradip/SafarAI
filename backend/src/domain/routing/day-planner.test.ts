import { describe, expect, it } from 'vitest';
import {
  DAY_PLANNING_RULES,
  InvalidRouteGeometryError,
  RouteAxis,
  addCalendarDays,
  assessPace,
  buildDayTimeline,
  computeEventClockTime,
  describeOvernightEndpoint,
  formatTimelineSlot,
  parseClockTime,
  planDaySegments,
  timeSlotFromMinutes,
  timeSlotWithDate,
  validateDaySegments,
  validateTimelineEntries,
  type LngLat,
  type TimelineEntry,
} from './day-planner.js';

/** A straight test route along a meridian, with provider-style steps. */
function makeAxis(steps: Array<{ km: number; minutes: number; road?: string }>) {
  const totalKm = steps.reduce((sum, s) => sum + s.km, 0);
  const totalMinutes = steps.reduce((sum, s) => sum + s.minutes, 0);
  const coordinates: LngLat[] = [
    [88.0, 22.5],
    [88.0, 22.5 + totalKm / 111],
  ];
  const route = {
    legs: [
      {
        distanceMeters: totalKm * 1000,
        durationSeconds: totalMinutes * 60,
        steps: steps.map((s) => ({
          distanceMeters: s.km * 1000,
          durationSeconds: s.minutes * 60,
          location: coordinates[0],
          maneuver: { type: 'CONTINUE' as const, modifier: null },
          instruction: null,
          roadName: s.road ?? null,
        })),
      },
    ],
  };
  return new RouteAxis(coordinates, route, totalKm, totalMinutes);
}

describe('planDaySegments: the route is divided by its real drive time', () => {
  it('does not split distance evenly: a slow stretch gets fewer kilometres (regression)', () => {
    // 300 km fast in 180 min, then 100 km of slow hill road in 360 min: 540 min over 2 days.
    const axis = makeAxis([
      { km: 300, minutes: 180, road: 'NH 12' },
      { km: 100, minutes: 360, road: 'Ghat Road' },
    ]);

    const [day1, day2] = planDaySegments(axis, 2);

    expect(day1.driveMinutes).toBe(270);
    expect(day2.driveMinutes).toBe(270);
    // 270 min reaches 300 km + a quarter of the hill road, not the even-split 200 km.
    expect(day1.endKm).toBe(325);
    expect(day2.endKm - day2.startKm).toBe(75);
  });

  it('day totals add up exactly to the provider totals', () => {
    const axis = makeAxis([
      { km: 123.4, minutes: 77 },
      { km: 289.1, minutes: 211 },
      { km: 171.3, minutes: 299 },
    ]);
    for (const days of [1, 2, 3, 7]) {
      const segments = planDaySegments(axis, days);
      expect(segments).toHaveLength(days);
      expect(segments.reduce((sum, s) => sum + s.driveMinutes, 0)).toBe(axis.totalMinutes);
      expect(segments[0].startKm).toBe(0);
      expect(segments[segments.length - 1].endKm).toBe(axis.totalKm);
      for (let i = 1; i < segments.length; i++) expect(segments[i].startKm).toBe(segments[i - 1].endKm);
    }
  });

  it('a short route is not cut up to fill the calendar: remaining days have no driving (regression)', () => {
    const segments = planDaySegments(makeAxis([{ km: 150, minutes: 150 }]), 7);

    expect(segments.map((s) => s.kind)).toEqual(['DRIVING', ...Array(6).fill('NO_DRIVING')]);
    expect(segments[0]).toMatchObject({ startKm: 0, endKm: 150, driveMinutes: 150 });
    expect(segments[1]).toMatchObject({ startKm: 150, endKm: 150, driveMinutes: 0 });
  });

  it('never drives more days than requested, however long the route', () => {
    const segments = planDaySegments(makeAxis([{ km: 1900, minutes: 2000 }]), 2);

    expect(segments.map((s) => s.kind)).toEqual(['DRIVING', 'DRIVING']);
    expect(segments.map((s) => s.driveMinutes)).toEqual([1000, 1000]);
  });

  it('moves a boundary to a junction when one is close in drive time', () => {
    const axis = makeAxis([
      { km: 100, minutes: 395 },
      { km: 100, minutes: 325 },
    ]);
    // Target 360 min; no junction within 15 min, so the boundary stays mid-step.
    expect(planDaySegments(axis, 2)[0].endKm).toBeCloseTo(91.1, 1);
    const near = makeAxis([
      { km: 100, minutes: 370 },
      { km: 100, minutes: 350 },
    ]);
    expect(planDaySegments(near, 2)[0].endKm).toBe(100);
  });

  it('prevents boundary collision and zero-distance driving days on closely spaced step junctions (Slice 2)', () => {
    // 3 steps closely spaced: junction 1 at 360m, junction 2 at 362m
    const axis = makeAxis([
      { km: 100, minutes: 360, road: 'Road A' },
      { km: 1, minutes: 2, road: 'Road B' },
      { km: 100, minutes: 360, road: 'Road C' },
    ]);

    const segments = planDaySegments(axis, 3);
    expect(segments).toHaveLength(3);
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].kind === 'DRIVING') {
        expect(segments[i].endKm).toBeGreaterThan(segments[i].startKm);
        expect(segments[i].driveMinutes).toBeGreaterThan(0);
      }
    }
    expect(() => validateDaySegments(segments, axis.totalKm, axis.totalMinutes)).not.toThrow();
  });

  it('validateDaySegments throws on discontinuous or non-positive driving segments', () => {
    expect(() =>
      validateDaySegments(
        [
          { kind: 'DRIVING', startKm: 0, endKm: 50, driveMinutes: 60 },
          { kind: 'DRIVING', startKm: 50, endKm: 50, driveMinutes: 0 },
        ],
        50,
        60
      )
    ).toThrow(InvalidRouteGeometryError);

    expect(() =>
      validateDaySegments(
        [
          { kind: 'DRIVING', startKm: 0, endKm: 50, driveMinutes: 60 },
          { kind: 'DRIVING', startKm: 60, endKm: 100, driveMinutes: 60 },
        ],
        100,
        120
      )
    ).toThrow(InvalidRouteGeometryError);
  });

  it('works from geometry alone when the provider gives no steps', () => {
    const coordinates: LngLat[] = [
      [88.0, 22.5],
      [88.0, 24.5],
    ];
    const axis = new RouteAxis(coordinates, { legs: [] }, 400, 800);

    const [day1, day2] = planDaySegments(axis, 2);

    expect(day1).toMatchObject({ endKm: 200, driveMinutes: 400 });
    expect(day2).toMatchObject({ startKm: 200, endKm: 400, driveMinutes: 400 });
    expect(axis.roadAtKm(100)).toBeNull();
  });
});

describe('assessPace', () => {
  const axis = (minutes: number) => makeAxis([{ km: minutes, minutes }]);

  it('flags a route too long for the days chosen, and says how many days it needs', () => {
    // Roughly Kolkata to Siliguri: about 11 h in one day.
    const pace = assessPace(planDaySegments(axis(660), 1), 660);
    expect(pace).toMatchObject({ status: 'EXCESSIVE', longestDayDriveMinutes: 660, suggestedMinimumDays: 2 });
  });

  it('a long but possible day is LONG; a sensible one is COMFORTABLE', () => {
    expect(assessPace(planDaySegments(axis(540), 1), 540).status).toBe('LONG');
    expect(assessPace(planDaySegments(axis(660), 2), 660).status).toBe('COMFORTABLE');
  });

  it('counts driving and no-driving days', () => {
    expect(assessPace(planDaySegments(axis(150), 3), 150)).toMatchObject({ drivingDays: 1, noDrivingDays: 2, suggestedMinimumDays: 1 });
  });
});

describe('buildDayTimeline: clock times come from the drive times', () => {
  it('a day is not a fixed 07:30-18:30 template: its end follows from the drive (regression)', () => {
    const axis = makeAxis([{ km: 100, minutes: 90 }]);
    const [segment] = planDaySegments(axis, 1);

    const { entries, endMinute } = buildDayTimeline(axis, segment, 8 * 60, []);

    expect(entries.map((e) => e.kind)).toEqual(['DEPARTURE', 'DRIVE']);
    expect(entries[1]).toMatchObject({ startMinute: 490, endMinute: 580, fromKm: 0, toKm: 100 });
    expect(endMinute).toBe(580);
  });

  it('two different days do not repeat the same driving slots (regression)', () => {
    const axis = makeAxis([{ km: 600, minutes: 660 }]);
    const [day1, day2] = planDaySegments(axis, 2);

    const first = buildDayTimeline(axis, day1, 480, []).entries;
    const second = buildDayTimeline(axis, day2, 480, []).entries;

    const drives = (entries: typeof first) => entries.flatMap((e) => (e.kind === 'DRIVE' ? [[e.fromKm, e.toKm]] : []));
    expect(drives(first)).not.toEqual(drives(second));
    expect(drives(first).at(0)?.[0]).toBe(0);
    expect(drives(second).at(0)?.[0]).toBe(day2.startKm);
    expect(drives(second).at(-1)?.[1]).toBe(600);
  });

  it('suggests a break after continuous driving and times the rest after it', () => {
    const axis = makeAxis([{ km: 300, minutes: 300 }]);
    const [segment] = planDaySegments(axis, 1);

    const { entries, endMinute } = buildDayTimeline(axis, segment, 480, []);

    expect(entries.map((e) => e.kind)).toEqual(['DEPARTURE', 'DRIVE', 'BREAK', 'DRIVE']);
    expect(entries[1]).toMatchObject({ startMinute: 490, endMinute: 640 });
    expect(entries[2]).toMatchObject({ startMinute: 640, endMinute: 660 });
    expect(endMinute).toBe(490 + 300 + DAY_PLANNING_RULES.breakMinutes);
  });

  it('leaves out a break just before the end of the day', () => {
    const axis = makeAxis([{ km: 170, minutes: 170 }]);
    const [segment] = planDaySegments(axis, 1);

    expect(buildDayTimeline(axis, segment, 480, []).entries.map((e) => e.kind)).toEqual(['DEPARTURE', 'DRIVE']);
  });

  it('places a stop in route order and adds its time; the stop resets continuous driving', () => {
    const axis = makeAxis([{ km: 400, minutes: 400 }]);
    const [day] = planDaySegments(axis, 1);

    const { entries, endMinute } = buildDayTimeline(axis, day, 480, [
      { km: 250, minutes: 30, payload: 'second' },
      { km: 100, minutes: 45, payload: 'first' },
    ]);

    const stops = entries.flatMap((e) => (e.kind === 'STOP' ? [e.payload] : []));
    expect(stops).toEqual(['first', 'second']);
    expect(entries.filter((e) => e.kind === 'BREAK')).toHaveLength(0);
    expect(endMinute).toBe(490 + 400 + 45 + 30);
  });
});

describe('RouteAxis', () => {
  it('reports the provider road at a kilometre and the roads covering a stretch, longest first', () => {
    const axis = makeAxis([
      { km: 50, minutes: 50, road: 'NH 12' },
      { km: 200, minutes: 200, road: 'NH 27' },
      { km: 10, minutes: 10 },
    ]);

    expect(axis.roadAtKm(20)).toBe('NH 12');
    expect(axis.roadAtKm(255)).toBeNull();
    expect(axis.roadsBetween(0, 260)).toEqual(['NH 27', 'NH 12']);
  });

  it('projects a known point to its route position, and reports how far off the route it is', () => {
    const axis = makeAxis([{ km: 222, minutes: 222 }]);

    const on = axis.project(23.5, 88.0);
    expect(on.km).toBeCloseTo(111, 0);
    expect(on.offRouteKm).toBeLessThan(0.5);
    expect(axis.project(23.5, 88.5).offRouteKm).toBeGreaterThan(40);
  });

  it('a point at a route kilometre lies on the route geometry', () => {
    const axis = makeAxis([{ km: 222, minutes: 222 }]);
    const [lng, lat] = axis.pointAtKm(111);
    expect(lng).toBeCloseTo(88.0, 5);
    expect(lat).toBeCloseTo(23.5, 2);
  });
});

describe('RouteAxis geometry validation (Slice 1)', () => {
  it('rejects empty coordinates array with typed InvalidRouteGeometryError', () => {
    expect(() => new RouteAxis([], null, 100, 100)).toThrow(InvalidRouteGeometryError);
    try {
      new RouteAxis([], null, 100, 100);
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidRouteGeometryError);
      expect((err as InvalidRouteGeometryError).issues).toEqual([
        expect.objectContaining({ field: 'coordinates', reason: expect.stringContaining('no coordinates') }),
      ]);
    }
  });

  it('rejects a single-coordinate array with typed InvalidRouteGeometryError', () => {
    const single: LngLat[] = [[88.0, 22.5]];
    expect(() => new RouteAxis(single, null, 100, 100)).toThrow(InvalidRouteGeometryError);
    try {
      new RouteAxis(single, null, 100, 100);
    } catch (err) {
      expect((err as InvalidRouteGeometryError).issues).toEqual([
        expect.objectContaining({ field: 'coordinates', reason: expect.stringContaining('requires at least 2 points') }),
      ]);
    }
  });

  it('rejects coordinates with NaN or Infinity', () => {
    const nanCoords = [[88.0, Number.NaN], [88.0, 23.5]] as LngLat[];
    expect(() => new RouteAxis(nanCoords, null, 100, 100)).toThrow(InvalidRouteGeometryError);

    const infCoords = [[88.0, 22.5], [Number.POSITIVE_INFINITY, 23.5]] as LngLat[];
    expect(() => new RouteAxis(infCoords, null, 100, 100)).toThrow(InvalidRouteGeometryError);
  });

  it('rejects coordinates outside geographic boundaries', () => {
    const outOfBounds = [[88.0, 22.5], [195.0, 23.5]] as LngLat[];
    expect(() => new RouteAxis(outOfBounds, null, 100, 100)).toThrow(InvalidRouteGeometryError);

    const latOutOfBounds = [[88.0, -95.0], [88.0, 23.5]] as LngLat[];
    expect(() => new RouteAxis(latOutOfBounds, null, 100, 100)).toThrow(InvalidRouteGeometryError);
  });

  it('rejects negative or non-finite total distance or duration', () => {
    const validCoords: LngLat[] = [[88.0, 22.5], [88.0, 23.5]];
    expect(() => new RouteAxis(validCoords, null, -10, 100)).toThrow(InvalidRouteGeometryError);
    expect(() => new RouteAxis(validCoords, null, 100, -50)).toThrow(InvalidRouteGeometryError);
    expect(() => new RouteAxis(validCoords, null, Number.NaN, 100)).toThrow(InvalidRouteGeometryError);
  });

  it('never returns undefined for any pointAtKm query', () => {
    const axis = makeAxis([{ km: 100, minutes: 60 }]);
    expect(axis.pointAtKm(-50)).toEqual([88.0, 22.5]);
    expect(axis.pointAtKm(0)).toEqual([88.0, 22.5]);
    expect(axis.pointAtKm(50)[0]).toBeCloseTo(88.0, 5);
    expect(axis.pointAtKm(50)[1]).toBeDefined();
    expect(axis.pointAtKm(100)[1]).toBeDefined();
    expect(axis.pointAtKm(200)[1]).toBeDefined();
  });
});

describe('dates and clock times', () => {
  it('adds calendar days across month and year ends, whatever the server time zone', () => {
    expect(addCalendarDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addCalendarDays('2026-11-07', 0)).toBe('2026-11-07');
  });

  it('formats time slots with a correct period, including past midnight (regression: 36:00 read as AM)', () => {
    expect(timeSlotFromMinutes(480, 490)).toBe('08:00 AM - 08:10 AM');
    expect(timeSlotFromMinutes(720, 780)).toBe('12:00 PM - 01:00 PM');
    expect(timeSlotFromMinutes(0, 30)).toBe('12:00 AM - 12:30 AM');
    expect(timeSlotFromMinutes(23 * 60 + 30, 24 * 60 + 30)).toBe('11:30 PM - 12:30 AM');
    expect(timeSlotFromMinutes(36 * 60, 37 * 60)).toBe('12:00 PM - 01:00 PM');
  });

  it('parses only a valid 24-hour time', () => {
    expect(parseClockTime('08:30')).toBe(510);
    expect(parseClockTime('24:00')).toBeNull();
    expect(parseClockTime('8:30')).toBeNull();
  });
});

describe('Time calculations & absolute minutes (Slice 3: 2.C)', () => {
  it('associates an event with its correct calendar date and local clock time across midnight', () => {
    const baseDate = '2026-11-01';

    // Same day morning (08:30 AM = 510 min)
    const morning = computeEventClockTime(baseDate, 510);
    expect(morning).toEqual({
      absoluteMinutes: 510,
      dayOffset: 0,
      date: '2026-11-01',
      clockTime: '08:30 AM',
      hour24: 8,
      minute: 30,
    });

    // Same day evening (11:45 PM = 1425 min)
    const evening = computeEventClockTime(baseDate, 1425);
    expect(evening).toEqual({
      absoluteMinutes: 1425,
      dayOffset: 0,
      date: '2026-11-01',
      clockTime: '11:45 PM',
      hour24: 23,
      minute: 45,
    });

    // Past midnight (01:15 AM next day = 1515 min)
    const nextDayEarly = computeEventClockTime(baseDate, 1515);
    expect(nextDayEarly).toEqual({
      absoluteMinutes: 1515,
      dayOffset: 1,
      date: '2026-11-02',
      clockTime: '01:15 AM',
      hour24: 1,
      minute: 15,
    });
  });

  it('handles month boundaries and year transitions accurately in event calendar calculation', () => {
    // Non-leap year February rollover: 2026-02-28 + 1500 min (01:00 AM next day)
    const febEnd = computeEventClockTime('2026-02-28', 1500);
    expect(febEnd.date).toBe('2026-03-01');
    expect(febEnd.clockTime).toBe('01:00 AM');

    // Leap year February rollover: 2028-02-28 + 1500 min
    const leapFeb = computeEventClockTime('2028-02-28', 1500);
    expect(leapFeb.date).toBe('2028-02-29');

    // Year end rollover: 2026-12-31 + 1500 min
    const yearEnd = computeEventClockTime('2026-12-31', 1500);
    expect(yearEnd.date).toBe('2027-01-01');
  });

  it('rejects negative or non-finite event minutes', () => {
    expect(() => computeEventClockTime('2026-11-01', -10)).toThrow(InvalidRouteGeometryError);
    expect(() => computeEventClockTime('2026-11-01', Number.NaN)).toThrow(InvalidRouteGeometryError);
  });

  it('validates timeSlotFromMinutes start/end ordering and non-negative constraints', () => {
    expect(() => timeSlotFromMinutes(-5, 30)).toThrow(InvalidRouteGeometryError);
    expect(() => timeSlotFromMinutes(100, 50)).toThrow(InvalidRouteGeometryError);
  });

  it('timeSlotWithDate correctly detects midnight crossings', () => {
    const sameDay = timeSlotWithDate('2026-11-01', 480, 600);
    expect(sameDay.spansMidnight).toBe(false);
    expect(sameDay.startDate).toBe('2026-11-01');
    expect(sameDay.endDate).toBe('2026-11-01');
    expect(sameDay.timeSlot).toBe('08:00 AM - 10:00 AM');

    const midnightCross = timeSlotWithDate('2026-11-01', 1410, 1470);
    expect(midnightCross.spansMidnight).toBe(true);
    expect(midnightCross.startDate).toBe('2026-11-01');
    expect(midnightCross.endDate).toBe('2026-11-02');
    expect(midnightCross.timeSlot).toBe('11:30 PM - 12:30 AM');
  });

  it('validates timeline entries to ensure monotonic, non-overlapping ordering', () => {
    const validEntries: TimelineEntry<unknown>[] = [
      { kind: 'DEPARTURE', startMinute: 480, endMinute: 490, km: 0, dayOffset: 0 },
      { kind: 'DRIVE', startMinute: 490, endMinute: 600, fromKm: 0, toKm: 100, dayOffset: 0 },
      { kind: 'BREAK', startMinute: 600, endMinute: 620, km: 100, dayOffset: 0 },
      { kind: 'DRIVE', startMinute: 620, endMinute: 750, fromKm: 100, toKm: 200, dayOffset: 0 },
    ];
    expect(() => validateTimelineEntries(validEntries)).not.toThrow();

    // Overlapping entries: entry 1 ends at 600, entry 2 starts at 590
    const overlapping: TimelineEntry<unknown>[] = [
      { kind: 'DRIVE', startMinute: 490, endMinute: 600, fromKm: 0, toKm: 100, dayOffset: 0 },
      { kind: 'BREAK', startMinute: 590, endMinute: 610, km: 100, dayOffset: 0 },
    ];
    expect(() => validateTimelineEntries(overlapping)).toThrow(InvalidRouteGeometryError);

    // End before start
    const inverted: TimelineEntry<unknown>[] = [
      { kind: 'DRIVE', startMinute: 500, endMinute: 450, fromKm: 0, toKm: 100, dayOffset: 0 },
    ];
    expect(() => validateTimelineEntries(inverted)).toThrow(InvalidRouteGeometryError);
  });
});

describe('Driving breaks and charging stops rest policy (Slice 4: 2.D)', () => {
  it('charging stop shorter than rest threshold does not reset continuous driving timer', () => {
    // 300 km total in 300 minutes. Continuous drive limit is 150 min.
    // Place a 15-minute charging stop at km 100 (100 min in).
    // Because 15 min < 20 min threshold, continuous driving is NOT reset (remains 100 min).
    // The driver will reach the 150-min limit 50 minutes later (at km 150).
    const axis = makeAxis([{ km: 300, minutes: 300 }]);
    const [day] = planDaySegments(axis, 1);

    const { entries, metrics } = buildDayTimeline(axis, day, 480, [
      { km: 100, minutes: 15, payload: { kind: 'CHARGING', stop: 'charger-1' } },
    ]);

    // Check entry kinds
    const kinds = entries.map((e) => e.kind);
    // Departure -> Drive (to km 100) -> Stop (15m charge) -> Drive (50m to km 150) -> Break (20m rest) -> Drive (to end)
    expect(kinds).toEqual(['DEPARTURE', 'DRIVE', 'STOP', 'DRIVE', 'BREAK', 'DRIVE']);

    const drive1 = entries[1];
    expect(drive1).toMatchObject({ kind: 'DRIVE', fromKm: 0, toKm: 100 });

    const stop = entries[2];
    expect(stop).toMatchObject({ kind: 'STOP', km: 100, startMinute: drive1.endMinute });

    const drive2 = entries[3];
    // Drive 2 runs for 50 minutes (until continuous reaches 150 min), reaching km 150
    expect(drive2).toMatchObject({ kind: 'DRIVE', fromKm: 100, toKm: 150 });

    const breakItem = entries[4];
    expect(breakItem).toMatchObject({ kind: 'BREAK', km: 150 });

    // Metrics correctly separate categories
    expect(metrics.totalDrivingMinutes).toBe(300);
    expect(metrics.totalChargingMinutes).toBe(15);
    expect(metrics.totalRestMinutes).toBe(20); // only the 20m break counted as rest
  });

  it('charging stop alone does not reset continuous driving timer; charging and rest are independent (Issue 5 & 6)', () => {
    // 300 km total in 300 minutes. Continuous driving limit is 150 min.
    // Place a 30-minute charging stop at km 100.
    // Charging is vehicle energy replenishment, NOT driver rest. Continuous driving remains 100 min.
    // The driver reaches 150 min continuous drive limit 50 min later (at km 150), triggering a mandatory rest break.
    const axis = makeAxis([{ km: 300, minutes: 300 }]);
    const [day] = planDaySegments(axis, 1);

    const { entries, metrics } = buildDayTimeline(axis, day, 480, [
      { km: 100, minutes: 30, payload: { kind: 'CHARGING', stop: 'charger-1' } },
    ]);

    const kinds = entries.map((e) => e.kind);
    // Departure -> Drive (to 100) -> Stop (30m charge) -> Drive (50m to 150) -> Break (20m rest) -> Drive (to 300)
    expect(kinds).toEqual(['DEPARTURE', 'DRIVE', 'STOP', 'DRIVE', 'BREAK', 'DRIVE']);

    const drive2 = entries[3];
    expect(drive2).toMatchObject({ kind: 'DRIVE', fromKm: 100, toKm: 150 });

    const breakItem = entries[4];
    expect(breakItem).toMatchObject({ kind: 'BREAK', km: 150 });

    expect(metrics.totalDrivingMinutes).toBe(300);
    expect(metrics.totalChargingMinutes).toBe(30);
    expect(metrics.totalRestMinutes).toBe(20); // only the 20m break counted as rest; charging is NOT double-counted
  });

  it('charging stop with explicit qualifiesAsRest: true DOES reset continuous driving timer', () => {
    // 300 km total in 300 minutes. Place a 30-minute charging stop at km 100 with qualifiesAsRest: true.
    // Driver explicitly rests during the charge. Continuous drive resets to 0.
    // Next break is triggered 150 min after km 100 (at km 250).
    const axis = makeAxis([{ km: 300, minutes: 300 }]);
    const [day] = planDaySegments(axis, 1);

    const { entries, metrics } = buildDayTimeline(axis, day, 480, [
      { km: 100, minutes: 30, payload: { kind: 'CHARGING', stop: 'charger-1' }, qualifiesAsRest: true },
    ]);

    const kinds = entries.map((e) => e.kind);
    // Departure -> Drive (to 100) -> Stop (30m charge) -> Drive (150m to 250) -> Break (20m) -> Drive (to 300)
    expect(kinds).toEqual(['DEPARTURE', 'DRIVE', 'STOP', 'DRIVE', 'BREAK', 'DRIVE']);

    const drive2 = entries[3];
    expect(drive2).toMatchObject({ kind: 'DRIVE', fromKm: 100, toKm: 250 });

    expect(metrics.totalDrivingMinutes).toBe(300);
    expect(metrics.totalChargingMinutes).toBe(30);
    expect(metrics.totalRestMinutes).toBe(20); // 20m break
  });

  it('respects explicit qualifiesAsRest override flag on a stop', () => {
    const axis = makeAxis([{ km: 300, minutes: 300 }]);
    const [day] = planDaySegments(axis, 1);

    // Stop is 30 min, but explicitly marked qualifiesAsRest: false (e.g. driver busy handling gear)
    const { entries } = buildDayTimeline(axis, day, 480, [
      { km: 100, minutes: 30, payload: { kind: 'EQUIPMENT_CHECK' }, qualifiesAsRest: false },
    ]);

    // Break should be placed 50 min after stop (at km 150), because timer was not reset
    const breakItem = entries.find((e) => e.kind === 'BREAK')!;
    expect(breakItem).toBeDefined();
    expect(breakItem).toMatchObject({ km: 150 });
  });
});

describe('Phase 1 Trip Planning Stabilization: Comprehensive Regression Tests (Issues 1-9)', () => {
  describe('Issue 1: Empty and single-point route geometry handling', () => {
    it('rejects empty coordinates array with typed InvalidRouteGeometryError containing field and reason', () => {
      expect(() => new RouteAxis([], null, 100, 100)).toThrow(InvalidRouteGeometryError);
      try {
        new RouteAxis([], null, 100, 100);
      } catch (e) {
        expect(e).toBeInstanceOf(InvalidRouteGeometryError);
        const err = e as InvalidRouteGeometryError;
        expect(err.issues.some((i) => i.field === 'coordinates' && i.reason.includes('no coordinates'))).toBe(true);
      }
    });

    it('rejects 1-point coordinates array with typed InvalidRouteGeometryError', () => {
      const single: LngLat[] = [[88.0, 22.5]];
      expect(() => new RouteAxis(single, null, 100, 100)).toThrow(InvalidRouteGeometryError);
      try {
        new RouteAxis(single, null, 100, 100);
      } catch (e) {
        expect(e).toBeInstanceOf(InvalidRouteGeometryError);
        const err = e as InvalidRouteGeometryError;
        expect(err.issues.some((i) => i.field === 'coordinates' && i.reason.includes('at least 2 points'))).toBe(true);
      }
    });
  });

  describe('Issue 2: Invalid coordinate values and malformed route steps', () => {
    it('rejects non-finite coordinate numbers (NaN and Infinity)', () => {
      const nanCoord = [[88.0, Number.NaN], [88.0, 23.5]] as LngLat[];
      expect(() => new RouteAxis(nanCoord, null, 100, 100)).toThrow(InvalidRouteGeometryError);

      const infCoord = [[88.0, 22.5], [Number.POSITIVE_INFINITY, 23.5]] as LngLat[];
      expect(() => new RouteAxis(infCoord, null, 100, 100)).toThrow(InvalidRouteGeometryError);
    });

    it('rejects coordinates out of geographic range', () => {
      const badLng = [[190.0, 22.5], [88.0, 23.5]] as LngLat[];
      expect(() => new RouteAxis(badLng, null, 100, 100)).toThrow(InvalidRouteGeometryError);

      const badLat = [[88.0, 22.5], [88.0, -95.0]] as LngLat[];
      expect(() => new RouteAxis(badLat, null, 100, 100)).toThrow(InvalidRouteGeometryError);
    });

    it('rejects zero, negative or non-finite totalKm and totalMinutes in validateRouteGeometry', () => {
      const coords: LngLat[] = [[88.0, 22.5], [88.0, 23.5]];
      expect(() => new RouteAxis(coords, null, 0, 100)).toThrow(InvalidRouteGeometryError);
      expect(() => new RouteAxis(coords, null, 100, 0)).toThrow(InvalidRouteGeometryError);
      expect(() => new RouteAxis(coords, null, -10, 100)).toThrow(InvalidRouteGeometryError);
      expect(() => new RouteAxis(coords, null, 100, -50)).toThrow(InvalidRouteGeometryError);
      expect(() => new RouteAxis(coords, null, Number.NaN, 100)).toThrow(InvalidRouteGeometryError);
    });

    it('filters out malformed steps with zero, negative or non-finite values safely without NaN knots', () => {
      const coords: LngLat[] = [[88.0, 22.5], [88.0, 23.5]];
      const malformedRoute = {
        legs: [
          {
            distanceMeters: 100000,
            durationSeconds: 3600,
            steps: [
              { distanceMeters: -500, durationSeconds: 60, location: coords[0], maneuver: { type: 'CONTINUE' as const, modifier: null }, instruction: null, roadName: 'Bad 1' },
              { distanceMeters: 50000, durationSeconds: 0, location: coords[0], maneuver: { type: 'CONTINUE' as const, modifier: null }, instruction: null, roadName: 'Bad 2' },
              { distanceMeters: Number.NaN, durationSeconds: 120, location: coords[0], maneuver: { type: 'CONTINUE' as const, modifier: null }, instruction: null, roadName: 'Bad 3' },
              { distanceMeters: 50000, durationSeconds: 1800, location: coords[0], maneuver: { type: 'CONTINUE' as const, modifier: null }, instruction: null, roadName: 'Good NH 1' },
              { distanceMeters: 50000, durationSeconds: 1800, location: coords[1], maneuver: { type: 'CONTINUE' as const, modifier: null }, instruction: null, roadName: 'Good NH 2' },
            ],
          },
        ],
      };
      const axis = new RouteAxis(coords, malformedRoute, 100, 60);
      const knots = axis.getKnots();
      expect(knots.length).toBeGreaterThanOrEqual(2);
      for (const k of knots) {
        expect(Number.isFinite(k.km)).toBe(true);
        expect(Number.isFinite(k.minutes)).toBe(true);
      }
      expect(knots[0]).toEqual({ km: 0, minutes: 0 });
      expect(knots[knots.length - 1]).toEqual({ km: 100, minutes: 60 });
    });

    it('safely handles non-finite inputs to project() without crashing', () => {
      const axis = makeAxis([{ km: 100, minutes: 60 }]);
      expect(axis.project(Number.NaN, 88.0)).toEqual({ km: 0, offRouteKm: Number.POSITIVE_INFINITY });
      expect(axis.project(22.5, Number.POSITIVE_INFINITY)).toEqual({ km: 0, offRouteKm: Number.POSITIVE_INFINITY });
      expect(axis.project(120.0, 88.0)).toEqual({ km: 0, offRouteKm: Number.POSITIVE_INFINITY });
    });
  });

  describe('Issue 3: Day-boundary collisions and zero-distance driving days', () => {
    it('prevents zero-distance driving days on short routes requested across multiple days (0.1 km over 2 days)', () => {
      const coords: LngLat[] = [[88.0, 22.5], [88.0, 22.501]];
      const axis = new RouteAxis(coords, null, 0.1, 720);
      const segments = planDaySegments(axis, 2);

      expect(segments).toHaveLength(2);
      expect(segments[0]).toMatchObject({ kind: 'DRIVING', startKm: 0, endKm: 0.1, driveMinutes: 720 });
      expect(segments[1]).toMatchObject({ kind: 'NO_DRIVING', startKm: 0.1, endKm: 0.1, driveMinutes: 0 });
      expect(() => validateDaySegments(segments, 0.1, 720)).not.toThrow();
    });

    it('prevents zero-distance driving days when distance is small relative to requested days (0.2 km over 3 days)', () => {
      const coords: LngLat[] = [[88.0, 22.5], [88.0, 22.502]];
      const axis = new RouteAxis(coords, null, 0.2, 720);
      const segments = planDaySegments(axis, 3);

      expect(segments).toHaveLength(3);
      expect(segments[0]).toMatchObject({ kind: 'DRIVING', startKm: 0, endKm: 0.1 });
      expect(segments[1]).toMatchObject({ kind: 'DRIVING', startKm: 0.1, endKm: 0.2 });
      expect(segments[2]).toMatchObject({ kind: 'NO_DRIVING', startKm: 0.2, endKm: 0.2, driveMinutes: 0 });
      expect(segments[0].driveMinutes).toBeGreaterThan(0);
      expect(segments[1].driveMinutes).toBeGreaterThan(0);
      expect(() => validateDaySegments(segments, 0.2, 720)).not.toThrow();
    });

    it('guarantees strictly monotonic progression across all driving days', () => {
      const axis = makeAxis([
        { km: 50, minutes: 60 },
        { km: 0.5, minutes: 1 },
        { km: 50, minutes: 60 },
      ]);
      const segments = planDaySegments(axis, 3);
      for (let i = 0; i < segments.length; i++) {
        if (segments[i].kind === 'DRIVING') {
          expect(segments[i].endKm).toBeGreaterThan(segments[i].startKm);
          expect(segments[i].driveMinutes).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('Issue 4: Time calculations that wrap after 24 hours', () => {
    it('formatTimelineSlot computes calendar date rollover and multi-day offsets accurately', () => {
      const baseDate = '2026-11-01';

      // Slot within same day: 09:00 AM - 11:30 AM
      const sameDay = formatTimelineSlot(baseDate, 540, 690);
      expect(sameDay.timeSlot).toBe('09:00 AM - 11:30 AM');
      expect(sameDay.startDate).toBe('2026-11-01');
      expect(sameDay.endDate).toBe('2026-11-01');
      expect(sameDay.startDayOffset).toBe(0);
      expect(sameDay.endDayOffset).toBe(0);
      expect(sameDay.spansMidnight).toBe(false);

      // Slot crossing midnight: 11:00 PM to 01:30 AM next day
      const midnightCross = formatTimelineSlot(baseDate, 1380, 1530);
      expect(midnightCross.timeSlot).toBe('11:00 PM - 01:30 AM');
      expect(midnightCross.startDate).toBe('2026-11-01');
      expect(midnightCross.endDate).toBe('2026-11-02');
      expect(midnightCross.startDayOffset).toBe(0);
      expect(midnightCross.endDayOffset).toBe(1);
      expect(midnightCross.spansMidnight).toBe(true);

      // Event on day 2 entirely: 02:00 AM to 04:00 AM on day 2
      const day2Event = formatTimelineSlot(baseDate, 1560, 1680);
      expect(day2Event.timeSlot).toBe('02:00 AM - 04:00 AM');
      expect(day2Event.startDate).toBe('2026-11-02');
      expect(day2Event.endDate).toBe('2026-11-02');
      expect(day2Event.startDayOffset).toBe(1);
      expect(day2Event.endDayOffset).toBe(1);
      expect(day2Event.spansMidnight).toBe(false);
    });

    it('handles month-end and leap-year transitions across midnight accurately', () => {
      // Crossing from Nov 30 to Dec 1
      const novEnd = formatTimelineSlot('2026-11-30', 1400, 1460);
      expect(novEnd.startDate).toBe('2026-11-30');
      expect(novEnd.endDate).toBe('2026-12-01');

      // Leap year rollover from Feb 28 to Feb 29
      const leapRollover = formatTimelineSlot('2028-02-28', 1400, 1460);
      expect(leapRollover.startDate).toBe('2028-02-28');
      expect(leapRollover.endDate).toBe('2028-02-29');

      // Year-end rollover from Dec 31 to Jan 1
      const yearRollover = formatTimelineSlot('2026-12-31', 1400, 1460);
      expect(yearRollover.startDate).toBe('2026-12-31');
      expect(yearRollover.endDate).toBe('2027-01-01');
    });
  });

  describe('Issue 5 & 6: Charging stops vs Rest policies and metric independence', () => {
    it('maintains complete metric independence: driving, charging, meals and rest are mutually exclusive and additive', () => {
      const axis = makeAxis([{ km: 400, minutes: 400 }]);
      const [day] = planDaySegments(axis, 1);

      // km 80: 30-min charging stop (vehicle operation)
      // km 180: 45-min meal stop (food)
      // km 280: 15-min scenic stop (other)
      const { metrics } = buildDayTimeline(axis, day, 480, [
        { km: 80, minutes: 30, payload: { kind: 'CHARGING' } },
        { km: 180, minutes: 45, payload: { kind: 'FOOD' } },
        { km: 280, minutes: 15, payload: { kind: 'VIEW' } },
      ]);

      expect(metrics.totalDrivingMinutes).toBe(400);
      expect(metrics.totalChargingMinutes).toBe(30);
      expect(metrics.totalMealMinutes).toBe(45);
      expect(metrics.totalOtherStopMinutes).toBe(15);
      // Continuous drive reached 150m at km 150 (since 80m + 70m = 150m, charge did not reset timer) -> 20m Break 1 inserted.
      // After Food at km 180 resets timer, drive reaches 150m again at km 330 (100m + 50m = 150m, view did not reset) -> 20m Break 2 inserted.
      // Total rest minutes = 20 + 20 = 40 min.
      expect(metrics.totalRestMinutes).toBe(40);
      // Total elapsed equals departure (10) + driving (400) + charge (30) + meal (45) + view (15) + rest breaks (40) = 540 min
      expect(metrics.totalElapsedMinutes).toBe(540);
    });
  });

  describe('Issue 7: Overnight endpoints that are not verified accommodation', () => {
    it('describeOvernightEndpoint marks endpoint as unverified with clear warning when no verified accommodation exists', () => {
      const axis = makeAxis([{ km: 500, minutes: 500, road: 'NH 44' }]);
      const endpoint = describeOvernightEndpoint(axis, 250, null);

      expect(endpoint.isVerifiedRestLocation).toBe(false);
      expect(endpoint.roadName).toBe('NH 44');
      expect(endpoint.unverifiedNotice).toContain('unconfirmed overnight point');
      expect(endpoint.unverifiedNotice).toContain('SafarAI has no verified accommodation or rest facilities on record');
    });

    it('describeOvernightEndpoint marks endpoint as verified when verified place is provided', () => {
      const axis = makeAxis([{ km: 500, minutes: 500, road: 'NH 44' }]);
      const verified = { name: 'Verified Highway Motel', coordinates: [77.5, 13.0] as LngLat };
      const endpoint = describeOvernightEndpoint(axis, 250, verified);

      expect(endpoint.isVerifiedRestLocation).toBe(true);
      expect(endpoint.coordinates).toEqual([77.5, 13.0]);
      expect(endpoint.unverifiedNotice).toBeUndefined();
    });
  });

  describe('Issue 8: Short routes requested across too many days', () => {
    it('assessPace issues clear planning limitation for short routes spread across many days', () => {
      // 100 km / 90 minutes requested across 5 days
      const axis = makeAxis([{ km: 100, minutes: 90 }]);
      const segments = planDaySegments(axis, 5);

      const pace = assessPace(segments, 90);
      expect(pace.drivingDays).toBe(1);
      expect(pace.noDrivingDays).toBe(4);
      expect(pace.planningLimitation).toBe(
        'The planned drive completes in 1 day(s); the remaining 4 day(s) are free destination days.'
      );
    });

    it('suggests minimum days when route includes an excessive driving day', () => {
      // 1200 km / 1200 min in 1 day (excessive > 600 min)
      const axis = makeAxis([{ km: 1200, minutes: 1200 }]);
      const segments = planDaySegments(axis, 1);

      const pace = assessPace(segments, 1200);
      expect(pace.status).toBe('EXCESSIVE');
      expect(pace.suggestedMinimumDays).toBe(3); // 1200 / 480 rounded up = 3
      expect(pace.planningLimitation).toContain('We strongly recommend planning at least 3 days');
    });
  });

  describe('Issue 9: Route interpolation with uneven speed and long provider steps', () => {
    it('interpolates accurately through long provider steps with uneven speeds', () => {
      // Fast stretch: 100 km in 60 min (100 km/h)
      // Long slow stretch: 200 km in 300 min (40 km/h)
      // Fast stretch: 100 km in 60 min (100 km/h)
      const axis = makeAxis([
        { km: 100, minutes: 60, road: 'Expressway A' },
        { km: 200, minutes: 300, road: 'Mountain Pass B' },
        { km: 100, minutes: 60, road: 'Expressway C' },
      ]);

      // At 60 minutes: exactly 100 km
      expect(axis.kmAtMinutes(60)).toBeCloseTo(100, 1);
      // At 210 minutes (midway through mountain pass: 60 + 150): should be 100 + 100 = 200 km
      expect(axis.kmAtMinutes(210)).toBeCloseTo(200, 1);
      // At 360 minutes (end of mountain pass): exactly 300 km
      expect(axis.kmAtMinutes(360)).toBeCloseTo(300, 1);
      // At 390 minutes (midway through final expressway: 360 + 30): should be 300 + 50 = 350 km
      expect(axis.kmAtMinutes(390)).toBeCloseTo(350, 1);
      // At 420 minutes (end): exactly 400 km
      expect(axis.kmAtMinutes(420)).toBe(400);

      // In reverse: minutes at km
      expect(axis.minutesAtKm(100)).toBeCloseTo(60, 1);
      expect(axis.minutesAtKm(200)).toBeCloseTo(210, 1);
      expect(axis.minutesAtKm(300)).toBeCloseTo(360, 1);
      expect(axis.minutesAtKm(350)).toBeCloseTo(390, 1);
    });
  });

  describe('Phase 2.1: Exact Distance Boundary & Continuity Stabilization', () => {
    function assertPlanInvariants(
      segments: ReturnType<typeof planDaySegments>,
      totalKm: number,
      totalMinutes: number
    ) {
      expect(segments.length).toBeGreaterThan(0);
      expect(segments[0].startKm).toBe(0);

      let cumulativeDriveKm = 0;
      let cumulativeDriveMinutes = 0;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];

        // 1. All distances finite and non-negative
        expect(Number.isFinite(seg.startKm)).toBe(true);
        expect(Number.isFinite(seg.endKm)).toBe(true);
        expect(seg.startKm).toBeGreaterThanOrEqual(0);
        expect(seg.endKm).toBeGreaterThanOrEqual(0);

        // 2. No segment ending beyond actual route distance
        expect(seg.endKm).toBeLessThanOrEqual(totalKm + 1e-9);

        // 3. Exact continuity with previous segment
        if (i > 0) {
          expect(seg.startKm).toBe(segments[i - 1].endKm);
        }

        if (seg.kind === 'DRIVING') {
          // 4. Positive distance and duration on driving days
          expect(seg.endKm).toBeGreaterThan(seg.startKm);
          expect(seg.driveMinutes).toBeGreaterThan(0);
          cumulativeDriveKm += seg.endKm - seg.startKm;
          cumulativeDriveMinutes += seg.driveMinutes;
        } else {
          // 5. Zero drive minutes and stationary at route end on non-driving days
          expect(seg.driveMinutes).toBe(0);
          expect(seg.startKm).toBe(totalKm);
          expect(seg.endKm).toBe(totalKm);
        }
      }

      // 6. Final segment ends at actual route distance
      expect(segments[segments.length - 1].endKm).toBe(totalKm);

      // 7. Exact total distance conservation (no phantom km)
      expect(cumulativeDriveKm).toBeCloseTo(totalKm, 6);

      // 8. Exact total duration conservation
      expect(cumulativeDriveMinutes).toBeCloseTo(totalMinutes, 6);
    }

    it('1. Fractional distance boundaries: 0.14 km over 3 days and 0.24 km over 3 days', () => {
      const axis14 = makeAxis([{ km: 0.14, minutes: 10 }]);
      const seg14 = planDaySegments(axis14, 3);
      assertPlanInvariants(seg14, 0.14, 10);
      expect(seg14[0].endKm).toBe(0.14);
      expect(seg14[1].startKm).toBe(0.14);
      expect(seg14[1].kind).toBe('NO_DRIVING');

      const axis24 = makeAxis([{ km: 0.24, minutes: 15 }]);
      const seg24 = planDaySegments(axis24, 3);
      assertPlanInvariants(seg24, 0.24, 15);
      expect(seg24[seg24.length - 1].endKm).toBe(0.24);
    });

    it('2. Rounding immediately below and above 0.1 km boundaries: 0.199, 0.201, 0.299, 0.301 km', () => {
      const cases = [
        { km: 0.199, minutes: 10, days: 3 },
        { km: 0.201, minutes: 12, days: 3 },
        { km: 0.299, minutes: 15, days: 3 },
        { km: 0.301, minutes: 18, days: 3 },
      ];

      for (const c of cases) {
        const axis = makeAxis([{ km: c.km, minutes: c.minutes }]);
        const seg = planDaySegments(axis, c.days);
        assertPlanInvariants(seg, c.km, c.minutes);
      }
    });

    it('3. Exact distance continuity across all adjacent pairs (prev.endKm === next.startKm)', () => {
      const axis = makeAxis([{ km: 0.19, minutes: 10 }]);
      const seg = planDaySegments(axis, 3);
      assertPlanInvariants(seg, 0.19, 10);
      expect(seg[0].endKm).toBe(seg[1].startKm);
      expect(seg[1].endKm).toBe(seg[2].startKm);
    });

    it('4. Multiple NO_DRIVING days: 0.29 km over 5 days', () => {
      const axis = makeAxis([{ km: 0.29, minutes: 20 }]);
      const seg = planDaySegments(axis, 5);
      assertPlanInvariants(seg, 0.29, 20);
      const driving = seg.filter((s) => s.kind === 'DRIVING');
      const noDriving = seg.filter((s) => s.kind === 'NO_DRIVING');
      expect(driving.length).toBe(1); // 20m drive only needs 1 day
      expect(noDriving.length).toBe(4);
      for (const nd of noDriving) {
        expect(nd.startKm).toBe(0.29);
        expect(nd.endKm).toBe(0.29);
        expect(nd.driveMinutes).toBe(0);
      }
    });

    it('5. Short route with excessive requested days: 0.05 km over 7 days', () => {
      const axis = makeAxis([{ km: 0.05, minutes: 5 }]);
      const seg = planDaySegments(axis, 7);
      assertPlanInvariants(seg, 0.05, 5);
      expect(seg.length).toBe(7);
      expect(seg[0].kind).toBe('DRIVING');
      expect(seg[0].startKm).toBe(0);
      expect(seg[0].endKm).toBe(0.05);
      for (let i = 1; i < 7; i++) {
        expect(seg[i].kind).toBe('NO_DRIVING');
        expect(seg[i].startKm).toBe(0.05);
        expect(seg[i].endKm).toBe(0.05);
      }
    });

    it('6. Long route with fractional final distance: 580.46 km and 842.73 km', () => {
      const axis580 = makeAxis([{ km: 580.46, minutes: 600 }]);
      const seg580 = planDaySegments(axis580, 3);
      assertPlanInvariants(seg580, 580.46, 600);
      expect(seg580[seg580.length - 1].endKm).toBe(580.46);

      const axis842 = makeAxis([{ km: 842.73, minutes: 900 }]);
      const seg842 = planDaySegments(axis842, 4);
      assertPlanInvariants(seg842, 842.73, 900);
      expect(seg842[seg842.length - 1].endKm).toBe(842.73);
    });

    it('7. Exact total distance conservation (no phantom kilometres created)', () => {
      // 0.19 km must never create 0.20 km of driving
      const axis = makeAxis([{ km: 0.19, minutes: 720 }]);
      const seg = planDaySegments(axis, 2);
      assertPlanInvariants(seg, 0.19, 720);
      const totalDriven = seg
        .filter((s) => s.kind === 'DRIVING')
        .reduce((sum, s) => sum + (s.endKm - s.startKm), 0);
      expect(totalDriven).toBe(0.19);
      expect(totalDriven).not.toBe(0.2);
    });

    it('8. Exact total duration conservation with sub-minute driving day', () => {
      const axis = makeAxis([{ km: 0.5, minutes: 0.4 }]);
      const seg = planDaySegments(axis, 2);
      assertPlanInvariants(seg, 0.5, 0.4);
      expect(seg[0].driveMinutes).toBe(0.4);
    });

    it('9. No generated segment ends beyond actual route distance', () => {
      const routes = [0.14, 0.19, 0.24, 0.29, 0.3, 580.46];
      for (const r of routes) {
        const axis = makeAxis([{ km: r, minutes: 60 }]);
        const seg = planDaySegments(axis, 3);
        for (const s of seg) {
          expect(s.endKm).toBeLessThanOrEqual(r);
        }
      }
    });
  });
});

