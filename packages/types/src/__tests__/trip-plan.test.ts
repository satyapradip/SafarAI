import { describe, it, expect } from 'vitest';
import {
  tripPlanSchema,
  tripPlanProgressSchema,
  tripPlanRequestSchema,
  createTripPlanRequestSchema,
  createPlanningPolicyRequestSchema,
  derivePlanCompleteness,
  resolvePlanningPolicy,
  planningPolicySchema,
  PlanningPolicyDefaultsError,
  ARCHITECTURE_POLICY_DEFAULTS,
  type PlanningPolicyResolution,
  type TripPlan,
  type TripPlanProgress,
} from '../index.js';
import { baselinePolicy, chargingCandidate, fullPlan, unknownCompat, rejected, uuid } from './plan-fixtures.js';

type Plan = ReturnType<typeof fullPlan>;
// Tests mutate deep, typed fixtures freely; `any` keeps the mutations readable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const plan = (mutate?: (p: Loose) => void) => {
  const p = structuredClone(fullPlan()) as Plan;
  mutate?.(p);
  return p;
};
const valid = (p: unknown) => tripPlanSchema.safeParse(p).success;
const issuesOf = (p: unknown, schema: typeof tripPlanSchema | typeof tripPlanProgressSchema = tripPlanSchema) => {
  const r = schema.safeParse(p);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
/** Rejected, and for the stated reason (not some unrelated validation error). */
const expectRejected = (p: unknown, fragment: string, schema?: typeof tripPlanSchema | typeof tripPlanProgressSchema) => {
  const messages = issuesOf(p, schema);
  expect(messages.some((m) => m.includes(fragment)), `expected "${fragment}" in ${JSON.stringify(messages)}`).toBe(true);
};
const unavailable = (code: string, dependsOn: string | null = null) => ({
  status: 'UNAVAILABLE' as const,
  reason: { code, message: null, dependsOn },
});
const failed = (code: string) => ({ status: 'FAILED' as const, error: { code, message: 'test failure', retryable: true } });
const est = (value: number, lower: number | null = null, upper: number | null = null) => ({ value, lower, upper });
const items = (x: Loose, day = 0): Loose[] => x.itinerary.data.days[day].items;
const withoutChargingItems = (x: Loose) => {
  x.itinerary.data.days[0].items = items(x).filter((i) => i.kind !== 'CHARGING_STOP');
};

describe('TripPlan', () => {
  it('accepts a full, consistent plan', () => {
    const result = tripPlanSchema.safeParse(plan());
    expect(result.error?.issues).toBeUndefined();
    expect(derivePlanCompleteness(result.data as TripPlan)).toEqual({ completeness: 'COMPLETE', coreUsable: true });
  });

  it('accepts a partial plan: core ready, context sections unavailable', () => {
    const p = plan((x) => {
      Object.assign(x, {
        weather: unavailable('WEATHER_PROVIDER_UNAVAILABLE'),
        safety: unavailable('SAFETY_SOURCE_UNAVAILABLE'),
        places: unavailable('PLACES_PROVIDER_UNAVAILABLE'),
        itinerary: unavailable('DEPENDENCY_UNAVAILABLE', 'PLACES'),
      });
    });
    expect(issuesOf(p)).toEqual([]);
    expect(derivePlanCompleteness(tripPlanSchema.parse(p))).toEqual({ completeness: 'PARTIAL', coreUsable: true });
  });

  it('a STALE section keeps its data, stays core-usable and makes the plan PARTIAL', () => {
    const p = plan((x) => {
      x.weather.status = 'STALE';
    });
    expect(issuesOf(p)).toEqual([]);
    expect(derivePlanCompleteness(tripPlanSchema.parse(p))).toEqual({ completeness: 'PARTIAL', coreUsable: true });
    // STALE references still resolve.
    const staleRoute = plan((x) => {
      x.route.status = 'STALE';
    });
    expect(issuesOf(staleRoute)).toEqual([]);
  });

  it('route failure: dependent sections are unavailable, never ready', () => {
    const dependsOnRoute = unavailable('DEPENDENCY_UNAVAILABLE', 'ROUTE');
    const p = plan((x) => {
      Object.assign(x, {
        route: failed('ROUTE_PROVIDER_UNAVAILABLE'),
        energy: dependsOnRoute,
        charging: dependsOnRoute,
        places: dependsOnRoute,
        weather: dependsOnRoute,
        safety: dependsOnRoute,
        itinerary: dependsOnRoute,
      });
    });
    expect(issuesOf(p)).toEqual([]);
    expect(derivePlanCompleteness(tripPlanSchema.parse(p))).toEqual({ completeness: 'FAILED', coreUsable: false });
    // A section cannot claim data without a route.
    expectRejected(plan((x) => Object.assign(x, { route: failed('NO_ROUTE_FOUND') })), 'cannot have data without a route');
  });

  it('charging cannot have data without an energy result', () => {
    expectRejected(plan((x) => Object.assign(x, { energy: failed('ENGINE_ERROR') })), 'charging cannot have data without an energy result');
  });

  it('AI failure leaves the core plan usable', () => {
    const p = plan((x) => Object.assign(x, { itinerary: failed('AI_VALIDATION_FAILED') }));
    expect(issuesOf(p)).toEqual([]);
    expect(derivePlanCompleteness(tripPlanSchema.parse(p))).toEqual({ completeness: 'PARTIAL', coreUsable: true });
  });

  describe('itinerary references', () => {
    it('resolve to objects that exist in the plan', () => {
      expect(issuesOf(plan())).toEqual([]);
    });

    it.each([
      ['unknown place', (x: Loose) => (items(x)[3].ref = { type: 'PLACE', placeId: uuid(999) }), 'place is not in this plan'],
      [
        'unknown charging stop',
        (x: Loose) => (items(x)[2].ref = { type: 'CHARGING_STOP', stationId: uuid(999) }),
        'charging stop is not a planned stop',
      ],
      [
        'segment beyond route',
        (x: Loose) => (items(x)[1].ref = { type: 'ROUTE_SEGMENT', fromMeters: 0, toMeters: 50_000 }),
        'route segment lies outside the route',
      ],
      [
        'unknown advisory',
        (x: Loose) => (items(x)[1].warningRefs = [{ type: 'SAFETY_ADVISORY', advisoryId: 'nope' }]),
        'warning reference is not in this plan',
      ],
      [
        'unknown weather checkpoint',
        (x: Loose) => (items(x)[3].warningRefs = [{ type: 'WEATHER_CHECKPOINT', checkpointId: 'nope' }]),
        'warning reference is not in this plan',
      ],
      [
        'alternative to unknown place',
        (x: Loose) => (items(x)[3].weatherAlternative = { originalPlaceId: uuid(999), reason: 'r', weatherCheckpointId: 'wx-1' }),
        'original place is not in this plan',
      ],
      [
        'alternative citing an unknown weather checkpoint',
        (x: Loose) => (items(x)[3].weatherAlternative.weatherCheckpointId = 'nope'),
        'weather checkpoint is not in this plan',
      ],
      ['overnight at a non-hotel', (x: Loose) => (items(x)[4].ref = { type: 'PLACE', placeId: uuid(203) }), 'must reference a HOTEL'],
      ['kind/ref mismatch', (x: Loose) => (items(x)[0].ref = { type: 'DESTINATION' }), 'DEPART items must reference ORIGIN'],
      ['wrong day date', (x: Loose) => (x.itinerary.data.days[0].date = '2026-10-11'), 'day date must follow the trip start date'],
    ])('rejects %s', (_label, mutate, reason) => {
      expectRejected(plan(mutate), reason);
    });

    it('rejects index-based weather references (stable ids only)', () => {
      expect(valid(plan((x) => (items(x)[3].warningRefs = [{ type: 'WEATHER_CHECKPOINT', checkpointIndex: 0 }])))).toBe(false);
    });

    it('rejects operational facts duplicated onto itinerary items', () => {
      for (const extra of [
        { socExpectedPercent: 50 },
        { coordinates: { latitude: 12, longitude: 77 } },
        { chargingPowerKw: 60 },
        { tariffPerKwh: 18 },
        { estimatedCost: 100 },
        { timeSlot: '08:00 AM - 09:00 AM' },
      ]) {
        expect(valid(plan((x) => Object.assign(items(x)[2], extra))), Object.keys(extra)[0]).toBe(false);
      }
    });
  });

  describe('itinerary order and cardinality', () => {
    it.each([
      ['no DEPART', (x: Loose) => items(x).shift(), 'exactly one DEPART item is required'],
      ['two DEPART items', (x: Loose) => items(x, 1).unshift({ ...items(x)[0], id: 'i0' }), 'exactly one DEPART item is required'],
      ['DEPART not first', (x: Loose) => items(x).reverse(), 'DEPART must be the first item of day 1'],
      ['no ARRIVE', (x: Loose) => items(x, 1).pop(), 'exactly one ARRIVE item is required'],
      ['two ARRIVE items', (x: Loose) => items(x, 1).push({ ...items(x, 1)[1], id: 'i8' }), 'exactly one ARRIVE item is required'],
      [
        'driving after ARRIVE',
        (x: Loose) => {
          const day2 = items(x, 1);
          day2.push(day2.shift());
        },
        'DRIVE cannot come after ARRIVE',
      ],
      [
        'overlapping route segments',
        (x: Loose) => (items(x, 1)[0].ref = { type: 'ROUTE_SEGMENT', fromMeters: 4_000, toMeters: 10_000 }),
        'route items must follow route order',
      ],
      [
        'a charging stop before the drive that reaches it',
        (x: Loose) => {
          const day1 = items(x);
          [day1[1], day1[2]] = [day1[2], day1[1]];
        },
        'route items must follow route order',
      ],
      ['the same charging stop twice', (x: Loose) => items(x).splice(3, 0, { ...items(x)[2], id: 'i3b' }), 'appears only once'],
      ['a planned stop missing from the itinerary', withoutChargingItems, 'is missing from the itinerary'],
      [
        'OVERNIGHT that does not end the day',
        (x: Loose) => {
          const day1 = items(x);
          [day1[3], day1[4]] = [day1[4], day1[3]];
        },
        'OVERNIGHT must be the last item of its day',
      ],
      [
        'OVERNIGHT after the last trip day',
        (x: Loose) => {
          x.intent.durationDays = 1;
          x.itinerary.data.days = [x.itinerary.data.days[0]];
        },
        'no overnight stay after the last trip day',
      ],
    ])('rejects %s', (_label, mutate, reason) => {
      expectRejected(plan(mutate as (x: Loose) => void), reason);
    });

    it('allows days at the destination after ARRIVE', () => {
      const p = plan((x) => {
        x.intent.durationDays = 3;
        x.itinerary.data.days.push({
          dayNumber: 3,
          date: '2026-10-12',
          summary: null,
          items: [{ ...items(x)[3], id: 'i9', warningRefs: [], weatherAlternative: null }],
        });
      });
      expect(issuesOf(p)).toEqual([]);
    });
  });

  it('ties charging compatibility to the vehicle snapshot (no assumed connector)', () => {
    const p = plan((x) => {
      x.vehicle.connectorCompatibility = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };
    });
    expectRejected(p, 'charging compatibility must match the vehicle snapshot');
  });

  it('compares connector compatibility as a set (order is not significant)', () => {
    const p = plan((x) => {
      x.vehicle.connectorCompatibility.supportedConnectors = ['TYPE2', 'CCS2'];
    });
    expect(issuesOf(p)).toEqual([]);
    expectRejected(
      plan((x) => (x.vehicle.connectorCompatibility.supportedConnectors = ['CCS2'])),
      'charging compatibility must match the vehicle snapshot',
    );
  });

  it('EV-only sections follow the journey mode', () => {
    const petrol = plan((x) => {
      x.intent.mode = 'PETROL';
      Object.assign(x, {
        vehicle: null,
        energy: { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } },
        charging: { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } },
      });
      // The itinerary references a charging stop, which no longer exists.
      withoutChargingItems(x);
    });
    expect(issuesOf(petrol)).toEqual([]);
    expectRejected(
      plan((x) => Object.assign(x, { energy: { status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } } })),
      'energy cannot be NOT_APPLICABLE in EV mode',
    );
  });

  it('belowMinimumReserve must agree with the policy', () => {
    expectRejected(
      plan((x) => (x.energy.data.belowMinimumReserve = true)),
      'belowMinimumReserve must match the policy minimum arrival SOC',
    );
  });

  it('validates schemaVersion', () => {
    expect(valid(plan((x) => Object.assign(x, { schemaVersion: 2 })))).toBe(false);
    expect(valid(plan((x) => Object.assign(x, { schemaVersion: undefined })))).toBe(false);
  });

  it('contains no legacy fabricated defaults and no legacy compatibility fields', () => {
    const serialized = JSON.stringify(tripPlanSchema.parse(plan()));
    for (const legacy of ['40.5', 'Tata Nexon', 'totalEstimatedCost', 'co2SavedKg', 'safetyScore', 'originName', 'turnByTurnManeuvers']) {
      expect(serialized).not.toContain(legacy);
    }
    for (const legacyField of ['originName', 'totalDurationMinutes', 'startingSocPercent', 'turnByTurnManeuvers', 'totalEstimatedCost']) {
      expect(valid(plan((x) => Object.assign(x, { [legacyField]: 1 }))), legacyField).toBe(false);
    }
  });

  it('rejects unknown keys in nested canonical shapes (strict)', () => {
    expect(valid(plan((x) => (x.intent.origin.socPercent = 50)))).toBe(false);
    expect(valid(plan((x) => (x.route.data.provenance.extra = 1)))).toBe(false);
    expect(valid(plan((x) => (x.charging.data.stops[0].location.alt = 1)))).toBe(false);
  });
});

describe('TripPlan cross-section consistency', () => {
  it('M1: charging cannot be NOT_REQUIRED when energy falls below the minimum reserve', () => {
    const notRequired = (x: Loose) => {
      x.charging.data = { outcome: 'NOT_REQUIRED', vehicleCompatibility: x.vehicle.connectorCompatibility };
      withoutChargingItems(x);
    };
    expect(issuesOf(plan(notRequired))).toEqual([]);
    expectRejected(
      plan((x) => {
        notRequired(x);
        x.energy.data.minimumSoc.percent = est(5);
        x.energy.data.belowMinimumReserve = true;
      }),
      'charging cannot be NOT_REQUIRED when energy falls below the minimum reserve',
    );
  });

  describe('M2: energy inputs come from the vehicle snapshot', () => {
    it('rejects an energy capacity or consumption that differs from the vehicle', () => {
      expectRejected(
        plan((x) => (x.energy.data.inputs.usableCapacityKwh = { value: 99, source: 'VEHICLE_PROFILE' })),
        'energy must use the usable capacity of the vehicle snapshot',
      );
      expectRejected(
        plan((x) => (x.energy.data.inputs.usableCapacityKwh = { value: 38, source: 'USER_ENTERED' })),
        'energy must use the usable capacity of the vehicle snapshot',
      );
      expectRejected(
        plan((x) => (x.energy.data.inputs.baseConsumptionKwhPerKm = { value: 0.2, source: 'VEHICLE_PROFILE' })),
        'energy must use the base consumption of the vehicle snapshot',
      );
    });

    const unknownCapacity = (x: Loose) => {
      x.vehicle.usableCapacityKwh = null;
    };

    it('unknown usable capacity: no energy estimate, never battery capacity relabelled', () => {
      expectRejected(plan(unknownCapacity), 'usable battery capacity is unknown, so there is no energy estimate');
      // Substituting the battery capacity as a VEHICLE_PROFILE input is still rejected.
      expectRejected(
        plan((x) => {
          unknownCapacity(x);
          x.energy.data.inputs.usableCapacityKwh = { value: 40, source: 'VEHICLE_PROFILE' };
        }),
        'energy must use the usable capacity of the vehicle snapshot',
      );
    });

    it('unknown usable capacity: energy UNAVAILABLE, route survives, no charging stops', () => {
      const p = plan((x) => {
        unknownCapacity(x);
        x.energy = unavailable('VEHICLE_FACTS_MISSING');
        x.charging = unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY');
        withoutChargingItems(x);
      });
      expect(issuesOf(p)).toEqual([]);
      expect(derivePlanCompleteness(tripPlanSchema.parse(p))).toEqual({ completeness: 'PARTIAL', coreUsable: false });
      // Not an engine failure, and charging stops cannot be planned without energy.
      expectRejected(
        plan((x) => {
          unknownCapacity(x);
          x.energy = failed('ENGINE_ERROR');
          x.charging = unavailable('DEPENDENCY_UNAVAILABLE', 'ENERGY');
          withoutChargingItems(x);
        }),
        'unknown usable capacity makes energy UNAVAILABLE',
      );
      expectRejected(
        plan((x) => {
          unknownCapacity(x);
          x.energy = unavailable('VEHICLE_FACTS_MISSING');
        }),
        'charging cannot have data without an energy result',
      );
    });

    it('rejects usable capacity above battery capacity', () => {
      expectRejected(
        plan((x) => (x.vehicle.usableCapacityKwh.value = 45)),
        'usable capacity cannot exceed battery capacity',
      );
    });
  });

  describe('M3: route-relative distances lie on the route (10 km)', () => {
    it.each([
      ['a charging stop', (x: Loose) => (x.charging.data.stops[0].routeDistanceMeters = 999_999)],
      ['a place', (x: Loose) => (x.places.data.places[0].routeDistanceMeters = 10_001)],
      ['a safety advisory', (x: Loose) => (x.safety.data.advisories[0].routeDistanceMeters = 20_000)],
      ['a weather checkpoint', (x: Loose) => (x.weather.data.checkpoints[0].routeDistanceMeters = 20_000)],
      ['an SOC profile point', (x: Loose) => (x.energy.data.socProfile[1].distanceMeters = 20_000)],
      ['the minimum SOC position', (x: Loose) => (x.energy.data.minimumSoc.atDistanceMeters = 20_000)],
      ['an energy segment', (x: Loose) => (x.energy.data.segments[0].toMeters = 20_000)],
    ])('rejects %s beyond the end of the route', (_label, mutate) => {
      expectRejected(plan(mutate), 'lies beyond the end of the route');
    });

    it('rejects a candidate beyond the end of the route', () => {
      expectRejected(
        plan((x) => {
          x.vehicle.connectorCompatibility = unknownCompat();
          x.charging.data = {
            outcome: 'COMPATIBILITY_UNKNOWN',
            vehicleCompatibility: unknownCompat(),
            candidates: [{ ...chargingCandidate(1), routeDistanceMeters: 50_000 }],
            rejected: rejected(),
          };
          withoutChargingItems(x);
        }),
        'lies beyond the end of the route',
      );
    });

    it('never lets an itinerary charging item reference a charging candidate (DEC-052)', () => {
      expectRejected(
        plan((x) => {
          x.vehicle.connectorCompatibility = unknownCompat();
          // The itinerary keeps its CHARGING_STOP item for station uuid(101), now only a candidate.
          x.charging.data = {
            outcome: 'COMPATIBILITY_UNKNOWN',
            vehicleCompatibility: unknownCompat(),
            candidates: [chargingCandidate(1)],
            rejected: rejected(),
          };
        }),
        'charging stop is not a planned stop in this plan',
      );
    });

    it('accepts positions exactly at the end of the route', () => {
      expect(issuesOf(plan((x) => (x.places.data.places[0].routeDistanceMeters = 10_000)))).toEqual([]);
    });
  });

  describe('H2: charging physics against vehicle, policy and energy', () => {
    it('rejects a charge time faster than the station power allows', () => {
      // 10 % of 38 kWh = 3.8 kWh at 60 kW needs at least 228 s.
      expectRejected(
        plan((x) => (x.charging.data.stops[0].estimatedChargeSeconds = est(100))),
        'takes at least 228 s',
      );
      expectRejected(
        plan((x) => (x.charging.data.stops[0].estimatedChargeSeconds = est(600, 60, 900))),
        'takes at least 228 s',
      );
      expect(issuesOf(plan((x) => (x.charging.data.stops[0].estimatedChargeSeconds = est(228))))).toEqual([]);
    });

    it('effective power needs a known vehicle limit and cannot exceed it', () => {
      expectRejected(
        plan((x) => (x.charging.data.stops[0].effectivePowerKw = est(50))),
        'effective power requires a known vehicle charge limit',
      );
      const limited = (x: Loose) => (x.vehicle.maxDcChargeKw = { value: 30, source: 'VEHICLE_PROFILE' });
      expect(
        issuesOf(
          plan((x) => {
            limited(x);
            x.charging.data.stops[0].effectivePowerKw = est(30);
          }),
        ),
      ).toEqual([]);
      expectRejected(
        plan((x) => {
          limited(x);
          x.charging.data.stops[0].effectivePowerKw = est(45);
        }),
        'effective power exceeds the vehicle charge limit',
      );
    });

    it('reachability margin must follow from arrival SOC and the policy', () => {
      expectRejected(
        plan((x) => (x.charging.data.stops[0].reachability.arrivalMarginPercent = 40)),
        'arrival margin must equal the arrival SOC minus the policy minimum arrival SOC',
      );
    });

    it('planned stops must keep the final arrival above the minimum reserve', () => {
      expectRejected(
        plan((x) => (x.charging.data.finalArrivalSocPercent = est(10))),
        'planned stops must keep the final arrival SOC above the minimum reserve',
      );
    });
  });

  describe('M4: section states and reason codes', () => {
    // The itinerary cites weather, so when weather has no data the itinerary depends on it.
    const weatherWithout = (weather: unknown) => (x: Loose) => {
      x.weather = weather;
      x.itinerary = unavailable('DEPENDENCY_UNAVAILABLE', 'WEATHER');
    };

    it('accepts a context section unavailable for its own reason', () => {
      expect(issuesOf(plan(weatherWithout(unavailable('WEATHER_PROVIDER_UNAVAILABLE'))))).toEqual([]);
    });

    it('rejects NON_EV_MODE as an UNAVAILABLE reason (it only means NOT_APPLICABLE)', () => {
      expectRejected(plan(weatherWithout(unavailable('NON_EV_MODE'))), 'Invalid enum value');
    });

    it('rejects a code that belongs to another section', () => {
      expectRejected(
        plan(weatherWithout(unavailable('SAFETY_SOURCE_UNAVAILABLE'))),
        'SAFETY_SOURCE_UNAVAILABLE is not a valid reason for the WEATHER section',
      );
      expectRejected(
        plan((x) => (x.itinerary = failed('NO_ROUTE_FOUND'))),
        'NO_ROUTE_FOUND is not a valid failure for the ITINERARY section',
      );
    });

    it('rejects a dependency the section does not have, or one that has data', () => {
      expectRejected(
        plan((x) => (x.weather = unavailable('DEPENDENCY_UNAVAILABLE', 'PLACES'))),
        'WEATHER does not depend on PLACES',
      );
      expectRejected(
        plan((x) => (x.itinerary = unavailable('DEPENDENCY_UNAVAILABLE', 'PLACES'))),
        'PLACES has not finished without data',
      );
    });

    it('rejects attempts that could not have happened without the route', () => {
      expectRejected(
        plan((x) => {
          const dependsOnRoute = unavailable('DEPENDENCY_UNAVAILABLE', 'ROUTE');
          Object.assign(x, {
            route: failed('NO_ROUTE_FOUND'),
            energy: dependsOnRoute,
            charging: dependsOnRoute,
            places: dependsOnRoute,
            weather: dependsOnRoute,
            itinerary: dependsOnRoute,
            safety: failed('SAFETY_SOURCE_UNAVAILABLE'),
          });
        }),
        'safety cannot be FAILED without a route',
      );
    });
  });

  describe('M5: persisted plans are terminal; progress is separate', () => {
    it('the persisted TripPlan rejects REQUESTED and CALCULATING sections', () => {
      expect(valid(plan((x) => (x.weather = { status: 'CALCULATING' })))).toBe(false);
      expect(valid(plan((x) => (x.itinerary = { status: 'REQUESTED' })))).toBe(false);
    });

    it('the progress schema accepts pending sections and reports IN_PROGRESS, not FAILED', () => {
      const calculating = plan((x) => {
        for (const key of ['route', 'energy', 'charging', 'places', 'weather', 'safety', 'itinerary']) x[key] = { status: 'CALCULATING' };
      });
      const parsed = tripPlanProgressSchema.safeParse(calculating);
      expect(parsed.error?.issues).toBeUndefined();
      expect(derivePlanCompleteness(parsed.data as TripPlanProgress)).toEqual({ completeness: 'IN_PROGRESS', coreUsable: false });

      // The itinerary cites a weather checkpoint, so it waits for weather too.
      const contextPending = plan((x) => {
        x.weather = { status: 'CALCULATING' };
        x.itinerary = { status: 'REQUESTED' };
      });
      expect(derivePlanCompleteness(tripPlanProgressSchema.parse(contextPending))).toEqual({
        completeness: 'IN_PROGRESS',
        coreUsable: true,
      });
    });

    it('the progress schema applies the same cross-section rules', () => {
      expectRejected(
        plan((x) => {
          x.route = { status: 'CALCULATING' };
        }),
        'cannot have data without a route',
        tripPlanProgressSchema,
      );
      // Work cannot stay pending once the route has finished without a result.
      expectRejected(
        plan((x) => {
          x.route = failed('NO_ROUTE_FOUND');
          for (const key of ['energy', 'charging', 'places', 'weather', 'safety', 'itinerary']) x[key] = { status: 'CALCULATING' };
        }),
        'cannot be CALCULATING without a route',
        tripPlanProgressSchema,
      );
    });
  });
});

describe('TripPlanRequest', () => {
  const intent = {
    mode: 'EV',
    origin: { name: 'Test Origin', latitude: 12, longitude: 77 },
    destination: { name: 'Test Destination', latitude: 12.06, longitude: 77.1 },
    startDate: '2026-10-10',
    durationDays: 1,
    travelerCount: 2,
  };
  const garage = { vehicleSource: 'GARAGE', vehicleId: uuid(50) };

  it('EV mode requires vehicle information; non-EV forbids it', () => {
    expect(tripPlanRequestSchema.safeParse({ intent }).success).toBe(false);
    expect(tripPlanRequestSchema.safeParse({ intent, ev: garage }).success).toBe(true);
    expect(tripPlanRequestSchema.safeParse({ intent: { ...intent, mode: 'PETROL' }, ev: garage }).success).toBe(false);
  });

  it.each(['origin', 'destination', 'startDate', 'durationDays', 'travelerCount', 'mode'])(
    'requires intent.%s (no default)',
    (field) => {
      const partial: Record<string, unknown> = { ...intent };
      delete partial[field];
      expect(tripPlanRequestSchema.safeParse({ intent: partial, ev: garage }).success).toBe(false);
    },
  );

  it('adds no vehicle, SOC or connector defaults', () => {
    const parsedGarage = tripPlanRequestSchema.parse({ intent, ev: garage });
    expect(parsedGarage.ev).toEqual(garage);
    const manual = tripPlanRequestSchema.parse({
      intent,
      ev: { vehicleSource: 'MANUAL', batteryCapacityKwh: 50, baseConsumptionKwhPerKm: 0.16, startingSocPercent: 70 },
    });
    expect(manual.ev).not.toHaveProperty('supportedConnectors');
    expect(manual.ev).not.toHaveProperty('usableCapacityKwh');
    expect(JSON.stringify(manual)).not.toMatch(/CCS2|40\.5|Tata Nexon/);
    // A manual vehicle must state its own facts, including starting SOC.
    expect(
      tripPlanRequestSchema.safeParse({
        intent,
        ev: { vehicleSource: 'MANUAL', batteryCapacityKwh: 50, baseConsumptionKwhPerKm: 0.16 },
      }).success,
    ).toBe(false);
    expect(manual.conditions).toBeUndefined();
    expect(manual.policy).toBeUndefined();
  });

  it('keeps stated supported connectors and rejects duplicates instead of de-duplicating them (DEC-052)', () => {
    const manual = { vehicleSource: 'MANUAL', batteryCapacityKwh: 50, baseConsumptionKwhPerKm: 0.16, startingSocPercent: 70 };
    const parsed = tripPlanRequestSchema.parse({ intent, ev: { ...manual, supportedConnectors: ['CCS2', 'TYPE2'] } });
    expect(parsed.ev).toMatchObject({ supportedConnectors: ['CCS2', 'TYPE2'] });
    expect(tripPlanRequestSchema.safeParse({ intent, ev: { ...manual, supportedConnectors: ['CCS2', 'CCS2'] } }).success).toBe(false);
    expect(tripPlanRequestSchema.safeParse({ intent, ev: { ...manual, supportedConnectors: [] } }).success).toBe(false);
  });

  it('rejects active HVAC without a cabin temperature (no default exists)', () => {
    expect(tripPlanRequestSchema.safeParse({ intent, ev: garage, policy: { hvacActive: true } }).success).toBe(false);
  });

  describe('H1: policy overrides are validated against the resolved policy', () => {
    const requestIssues = (policy: unknown, schema = tripPlanRequestSchema) => {
      const r = schema.safeParse({ intent, ev: garage, policy });
      return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    };

    it('rejects a one-sided override that contradicts a system default, naming both values', () => {
      expect(requestIssues({ minimumArrivalSocPercent: 25 })).toEqual([
        'policy.minimumArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC: minimumArrivalSocPercent=25 conflicts with the system default targetArrivalSocPercent=20; set targetArrivalSocPercent explicitly',
      ]);
      expect(requestIssues({ chargingTargetSocPercent: 15 })[0]).toContain(
        'charging target SOC must exceed the minimum arrival SOC: chargingTargetSocPercent=15 conflicts with the system default minimumArrivalSocPercent=15',
      );
    });

    it('rejects contradictory values supplied together', () => {
      expect(requestIssues({ minimumArrivalSocPercent: 30, targetArrivalSocPercent: 20 })).toEqual([
        'policy.targetArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC',
      ]);
    });

    it('a validated request always resolves', () => {
      for (const policy of [
        {},
        { minimumArrivalSocPercent: 18 },
        { minimumArrivalSocPercent: 25, targetArrivalSocPercent: 30 },
        { chargingTargetSocPercent: 90 },
      ]) {
        const parsed = tripPlanRequestSchema.parse({ intent, ev: garage, policy });
        expect(resolvePlanningPolicy(parsed.policy).ok, JSON.stringify(policy)).toBe(true);
      }
    });

    it('the standalone policy schema checks overrides against the configured defaults too', () => {
      const issues = (policy: unknown, schema = createPlanningPolicyRequestSchema()) => {
        const r = schema.safeParse(policy);
        return r.success ? [] : r.error.issues.map((i) => i.message);
      };
      expect(issues({ minimumArrivalSocPercent: 25 })[0]).toContain('conflicts with the system default targetArrivalSocPercent=20');
      expect(issues({ minimumArrivalSocPercent: 18 })).toEqual([]);
      const configured = createPlanningPolicyRequestSchema({
        minimumArrivalSocPercent: 25,
        targetArrivalSocPercent: 30,
        chargingTargetSocPercent: 80,
      });
      expect(issues({ minimumArrivalSocPercent: 28 }, configured)).toEqual([]);
      expect(issues({ targetArrivalSocPercent: 20 }, configured)[0]).toContain('system default minimumArrivalSocPercent=25');
    });

    it('validates against configured defaults, not only the baseline', () => {
      const configured = { minimumArrivalSocPercent: 25, targetArrivalSocPercent: 30, chargingTargetSocPercent: 80 };
      const schema = createTripPlanRequestSchema(configured);
      // Against the baseline (min 15) this is fine; against the configured min 25 it is not.
      expect(requestIssues({ targetArrivalSocPercent: 20 })).toEqual([]);
      expect(requestIssues({ targetArrivalSocPercent: 20 }, schema)[0]).toContain('system default minimumArrivalSocPercent=25');
    });

    it('rejects self-contradictory configured defaults when building (a configuration error)', () => {
      const bad = { minimumArrivalSocPercent: 30, targetArrivalSocPercent: 20, chargingTargetSocPercent: 70 };
      expect(() => createTripPlanRequestSchema(bad)).toThrow(PlanningPolicyDefaultsError);
      expect(() => createPlanningPolicyRequestSchema(bad)).toThrow(
        'targetArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC',
      );
    });
  });
});

describe('PlanningPolicy', () => {
  const resolved = (result: PlanningPolicyResolution) => {
    expect(result.ok, JSON.stringify(result)).toBe(true);
    if (!result.ok) throw new Error('unreachable');
    return result.policy;
  };
  const issuesOfResolution = (result: PlanningPolicyResolution) => {
    expect(result.ok).toBe(false);
    return result.ok ? [] : result.issues.map((i) => `${i.source} ${i.path.join('.')}: ${i.message}`);
  };

  it('tags omitted values SYSTEM_DEFAULT with the baseline defaults; comfort has no default', () => {
    const policy = resolved(resolvePlanningPolicy());
    expect(policy.minimumArrivalSocPercent).toEqual({ value: ARCHITECTURE_POLICY_DEFAULTS.minimumArrivalSocPercent, source: 'SYSTEM_DEFAULT' });
    expect(policy.targetArrivalSocPercent).toEqual({ value: 20, source: 'SYSTEM_DEFAULT' });
    expect(policy.minimumArrivalSocPercent.value).toBe(15);
    expect(policy.chargingTargetSocPercent).toEqual({ value: 70, source: 'SYSTEM_DEFAULT' });
    expect(policy.targetCabinTempC).toBeNull();
    expect(policy.hvacActive).toBeNull();
    expect(resolved(resolvePlanningPolicy(undefined))).toEqual(policy);
  });

  it('tags supplied values USER_SELECTED', () => {
    const policy = resolved(resolvePlanningPolicy({ minimumArrivalSocPercent: 18, targetCabinTempC: 22, hvacActive: true }));
    expect(policy.minimumArrivalSocPercent).toEqual({ value: 18, source: 'USER_SELECTED' });
    expect(policy.targetCabinTempC).toEqual({ value: 22, source: 'USER_SELECTED' });
  });

  it('resolves omitted thresholds from a valid custom configuration (defaults are configuration)', () => {
    const configured = { minimumArrivalSocPercent: 20, targetArrivalSocPercent: 25, chargingTargetSocPercent: 80 };
    const policy = resolved(resolvePlanningPolicy({}, configured));
    expect(policy.minimumArrivalSocPercent).toEqual({ value: 20, source: 'SYSTEM_DEFAULT' });
    expect(policy.targetArrivalSocPercent).toEqual({ value: 25, source: 'SYSTEM_DEFAULT' });
    expect(policy.chargingTargetSocPercent).toEqual({ value: 80, source: 'SYSTEM_DEFAULT' });
    // An override consistent with the configured defaults (not the baseline) resolves.
    const override = resolved(resolvePlanningPolicy({ minimumArrivalSocPercent: 24 }, configured));
    expect(override.minimumArrivalSocPercent).toEqual({ value: 24, source: 'USER_SELECTED' });
    expect(override.targetArrivalSocPercent).toEqual({ value: 25, source: 'SYSTEM_DEFAULT' });
    // A configured system default is a valid SYSTEM_DEFAULT value.
    expect(
      planningPolicySchema.safeParse({ ...baselinePolicy(), chargingTargetSocPercent: { value: 80, source: 'SYSTEM_DEFAULT' } })
        .success,
    ).toBe(true);
  });

  it('returns issues, never throws, for out-of-range or malformed request values', () => {
    for (const request of [
      { minimumArrivalSocPercent: 150 },
      { minimumArrivalSocPercent: -1 },
      { targetCabinTempC: 40 },
      { chargingTargetSocPercent: '70' },
      { reserve: 10 },
      null,
      'policy',
    ]) {
      let result: PlanningPolicyResolution | undefined;
      expect(() => (result = resolvePlanningPolicy(request)), JSON.stringify(request)).not.toThrow();
      expect(result?.ok, JSON.stringify(request)).toBe(false);
      if (result && !result.ok) expect(result.issues.every((i) => i.source === 'REQUEST')).toBe(true);
    }
    expect(issuesOfResolution(resolvePlanningPolicy({ minimumArrivalSocPercent: 150 }))[0]).toMatch(
      /^REQUEST minimumArrivalSocPercent: /,
    );
  });

  it('returns issues for contradictory overrides, one-sided against the defaults or supplied together', () => {
    expect(issuesOfResolution(resolvePlanningPolicy({ minimumArrivalSocPercent: 25 }))).toEqual([
      'REQUEST minimumArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC: minimumArrivalSocPercent=25 conflicts with the system default targetArrivalSocPercent=20; set targetArrivalSocPercent explicitly',
    ]);
    expect(issuesOfResolution(resolvePlanningPolicy({ chargingTargetSocPercent: 15 }))[0]).toContain(
      'conflicts with the system default minimumArrivalSocPercent=15',
    );
    expect(issuesOfResolution(resolvePlanningPolicy({ minimumArrivalSocPercent: 30, targetArrivalSocPercent: 20 }))).toEqual([
      'REQUEST targetArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC',
    ]);
    expect(issuesOfResolution(resolvePlanningPolicy({ hvacActive: true }))[0]).toContain(
      'active HVAC requires a target cabin temperature',
    );
    // Valid against one configuration, contradictory against another: checked against the defaults actually used.
    const configured = { minimumArrivalSocPercent: 30, targetArrivalSocPercent: 35, chargingTargetSocPercent: 80 };
    expect(resolvePlanningPolicy({ minimumArrivalSocPercent: 32 }, configured).ok).toBe(true);
    expect(issuesOfResolution(resolvePlanningPolicy({ minimumArrivalSocPercent: 32 }))[0]).toContain(
      'system default targetArrivalSocPercent=20',
    );
  });

  it('returns issues, never throws, for invalid configured defaults', () => {
    for (const defaults of [
      { minimumArrivalSocPercent: 50, targetArrivalSocPercent: 20, chargingTargetSocPercent: 70 },
      { minimumArrivalSocPercent: 15, targetArrivalSocPercent: 20, chargingTargetSocPercent: 15 },
      { minimumArrivalSocPercent: 15, targetArrivalSocPercent: 20 },
      { minimumArrivalSocPercent: 15, targetArrivalSocPercent: 20, chargingTargetSocPercent: 170 },
      null,
    ]) {
      let result: PlanningPolicyResolution | undefined;
      expect(() => (result = resolvePlanningPolicy({}, defaults)), JSON.stringify(defaults)).not.toThrow();
      expect(result?.ok, JSON.stringify(defaults)).toBe(false);
      if (result && !result.ok) expect(result.issues.every((i) => i.source === 'DEFAULTS')).toBe(true);
    }
    expect(
      issuesOfResolution(
        resolvePlanningPolicy({}, { minimumArrivalSocPercent: 50, targetArrivalSocPercent: 20, chargingTargetSocPercent: 70 }),
      ),
    ).toEqual(['DEFAULTS targetArrivalSocPercent: target arrival SOC must not be below the minimum arrival SOC']);
  });

  it('rejects untagged values and system-defaulted comfort settings', () => {
    const base = baselinePolicy();
    expect(planningPolicySchema.safeParse({ ...base, minimumArrivalSocPercent: { value: 15 } }).success).toBe(false);
    expect(
      planningPolicySchema.safeParse({ ...base, targetCabinTempC: { value: 22, source: 'SYSTEM_DEFAULT' } }).success,
    ).toBe(false);
    expect(planningPolicySchema.safeParse({ ...base, hvacActive: { value: false, source: 'SYSTEM_DEFAULT' } }).success).toBe(false);
  });

  it('keeps threshold relationships whatever the source', () => {
    const base = baselinePolicy();
    expect(
      planningPolicySchema.safeParse({ ...base, minimumArrivalSocPercent: { value: 30, source: 'SYSTEM_DEFAULT' } }).success,
    ).toBe(false);
    expect(
      planningPolicySchema.safeParse({ ...base, chargingTargetSocPercent: { value: 15, source: 'USER_SELECTED' } }).success,
    ).toBe(false);
    // Only the two documented relationships exist: a charging target below the target arrival SOC
    // but above the minimum is not rejected (no third rule is invented).
    expect(resolvePlanningPolicy({ chargingTargetSocPercent: 18 }).ok).toBe(true);
  });
});
