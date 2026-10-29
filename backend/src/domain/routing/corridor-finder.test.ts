import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CorridorFinder, type CorridorChargingResult, type PlannerVerification } from './corridor-finder.js';
import type { RouteWaypoint, VehicleConnectorCompatibility } from '@safarai/types';
import { buildPolyline, corridorQueryBufferMeters, projectOntoSegment, simplifyForQuery } from './route-geometry.js';
import { stationRepository, type StationRow } from '../../repositories/index.js';
import { InvalidEnergyInputError } from '../prediction/range-predictor.js';

// Deterministic test fixture (NOT real station data): builds a repository row from connector facts.
function stationRowFixture(f: {
  id: string;
  name: string;
  networkName: string;
  latitude: number;
  longitude: number;
  connectorTypes: Array<'CCS2' | 'TYPE2'>;
  maxPowerKw: number | null;
  tariffPerKwh: number | null;
  /** Verified connector facts from an (injected, test-only) trusted source; false = USER_REPORTED, never verified. */
  verified?: boolean;
}): StationRow {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const verified = f.verified ?? true;
  const sourceType = verified ? 'OCPI' : 'USER_REPORTED';
  return {
    id: f.id,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: f.name,
    networkName: f.networkName,
    address: 'test fixture',
    latitude: f.latitude,
    longitude: f.longitude,
    location: null,
    maxPowerKw: f.maxPowerKw,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: now,
    sourceUpdatedAt: null,
    lastVerifiedAt: verified ? new Date('2026-10-01T00:00:00.000Z') : null,
    expiresAt: verified ? new Date('2026-11-01T00:00:00.000Z') : null,
    reliabilityScore: null,
    createdAt: now,
    updatedAt: now,
    connectors: f.connectorTypes.map((connectorType, i) => ({
      id: `${f.id}-c${i}`,
      stationId: f.id,
      connectorType,
      powerKw: f.maxPowerKw,
      tariffPerKwh: f.tariffPerKwh,
      quantity: null,
      sourceType,
      sourceName: 'unit-test-fixture',
      fetchedAt: now,
      sourceUpdatedAt: null,
      createdAt: now,
      updatedAt: now,
    })),
    availabilities: [],
    reviews: [],
  } as unknown as StationRow;
}

describe('CorridorFinder & BMS Taper Curve (Sub-Phase 3A.3.3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('estimateChargeTime', () => {
    it('computes the non-linear charge time with a 1.35x taper factor above 60% SOC', () => {
      // 60 kWh battery from 20% to 80% at a 60 kW station.
      // Bulk: 20% -> 60% = 24 kWh -> 24 min. Taper: 60% -> 80% = 12 kWh -> 12 min x 1.35 = 16.2 min.
      // Overhead: 5 min. Estimate 45.2 min; the physical minimum is 36 kWh at 60 kW = 36 min.
      const result = CorridorFinder.estimateChargeTime({
        arrivalSocPercent: 20,
        targetSocPercent: 80,
        usableCapacityKwh: 60,
        stationPowerKw: 60,
      });

      expect(result.energyDeliveredKwh).toBeCloseTo(36, 3);
      expect(result.estimatedSeconds).toBeCloseTo(45.2 * 60, 6);
      expect(result.minimumSeconds).toBeCloseTo(36 * 60, 6);
      // No cost: station tariffs carry no currency (DEC-051).
      expect(result).not.toHaveProperty('estimatedCost');
    });

    it('takes longer per kWh in the taper phase than in the bulk phase', () => {
      const bulk = CorridorFinder.estimateChargeTime({ arrivalSocPercent: 40, targetSocPercent: 60, usableCapacityKwh: 50, stationPowerKw: 50 });
      const taper = CorridorFinder.estimateChargeTime({ arrivalSocPercent: 60, targetSocPercent: 80, usableCapacityKwh: 50, stationPowerKw: 50 });

      // Both deliver 10 kWh (20% of 50 kWh)
      expect(bulk.energyDeliveredKwh).toBeCloseTo(10, 3);
      expect(taper.energyDeliveredKwh).toBeCloseTo(10, 3);
      expect(taper.estimatedSeconds).toBeGreaterThan(bulk.estimatedSeconds);
      // The physical minimum does not depend on the taper model.
      expect(taper.minimumSeconds).toBeCloseTo(bulk.minimumSeconds, 3);
    });

    it('applies no 15-minute floor to a short top-up', () => {
      // 70% -> 80% of 60 kWh = 6 kWh at 120 kW: 6 x 1.35 / 120 h = 4.05 min, + 5 min overhead.
      const result = CorridorFinder.estimateChargeTime({ arrivalSocPercent: 70, targetSocPercent: 80, usableCapacityKwh: 60, stationPowerKw: 120 });

      expect(result.estimatedSeconds).toBeCloseTo(9.05 * 60, 6);
      expect(result.minimumSeconds).toBeCloseTo(3 * 60, 6);
    });

    it('uses a slow station at its own power, with no 15 kW floor', () => {
      // 20% -> 70% of 50 kWh at 7 kW: bulk 20 kWh, taper 5 kWh (x 1.35 = 6.75).
      const result = CorridorFinder.estimateChargeTime({ arrivalSocPercent: 20, targetSocPercent: 70, usableCapacityKwh: 50, stationPowerKw: 7 });

      expect(result.minimumSeconds).toBeCloseTo((25 / 7) * 3600, 6);
      expect(result.estimatedSeconds).toBeCloseTo((26.75 / 7) * 3600 + 300, 6);
      // At a 15 kW floor the minimum would have been 100 min.
      expect(result.minimumSeconds).toBeGreaterThan((25 / 15) * 3600);
    });

    it('never estimates below the physical minimum', () => {
      for (const [arrival, target, power] of [
        [5, 70, 7],
        [59, 61, 350],
        [65, 90, 22],
        [20, 60, 150],
      ]) {
        const r = CorridorFinder.estimateChargeTime({ arrivalSocPercent: arrival, targetSocPercent: target, usableCapacityKwh: 64, stationPowerKw: power });
        expect(r.estimatedSeconds).toBeGreaterThanOrEqual(r.minimumSeconds);
        expect(r.minimumSeconds).toBeCloseTo(((((target - arrival) / 100) * 64) / power) * 3600, 6);
      }
    });
  });

  describe('findChargingStops', () => {
    // Deterministic fixture route (NOT real geography): due east along latitude 18 from longitude 73.
    // Each step is 50 km (0.5 deg) and uses 10 kWh, i.e. 20% of a 50 kWh pack (0.4 %/km).
    const LAT = 18;
    const CAPACITY_KWH = 50;
    const RESERVE = 15;
    // The scenarios below were computed for an 80% charging target; the target is a policy input
    // (DEC-051), so they pass it explicitly. Other targets are covered separately.
    const TARGET = 80;
    const lonAtKm = (km: number) => 73 + km / 100;
    /** Test-only verification standing in for a future verified ingestion adapter and access check. */
    const TRUSTED: PlannerVerification = {
      connectorTrust: { trustedSources: ['OCPI'] },
      accessVerifier: () => 'VERIFIED',
      now: new Date('2026-10-13T10:00:00.000Z'),
    };
    /** Serves `rows` from the corridor query (the only station query: there is no all-stations fallback). */
    const mockStations = (rows: StationRow[]) => {
      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce(rows.map((r) => ({ id: r.id })));
      return vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce(rows);
    };

    /**
     * `steps` flat 10 kWh steps, or the given per-step net energies (positive = consumed), with the
     * regeneration already credited in each step (>= 0, default none), as `RangePredictor` reports them.
     */
    function route(steps: number | number[], departureSoc = 80, regeneration?: number[]) {
      const energies = typeof steps === 'number' ? Array.from({ length: steps }, () => 10) : steps;
      const waypoints: RouteWaypoint[] = [];
      let soc = departureSoc;
      energies.forEach((energyKwh, i) => {
        soc = Math.max(0, Math.min(100, soc - (energyKwh / CAPACITY_KWH) * 100));
        waypoints.push({
          latitude: LAT,
          longitude: lonAtKm(50 * (i + 1)),
          elevationMeters: null,
          distanceFromStartKm: 50 * (i + 1),
          // The energy model's waypoint SOC stops at 0%; the planner must not depend on it.
          estimatedSocPercent: soc,
          speedKmh: 80,
        });
      });
      return {
        waypoints,
        // The route geometry: here the steps are straight, so the polyline vertices are the step ends.
        coordinates: [[73, LAT] as [number, number], ...waypoints.map((w): [number, number] => [w.longitude, w.latitude])],
        stepNetEnergyKwh: energies,
        stepRegenerationKwh: regeneration ?? energies.map(() => 0),
        departureSocPercent: departureSoc,
        usableBatteryCapacityKwh: CAPACITY_KWH,
        safetyMarginPercent: RESERVE,
        chargingTargetSocPercent: TARGET,
        // The scenarios below exercise the confirmed-stop logic, so connector data and access are
        // verified by a test-only policy. Production verifies neither (covered separately).
        verification: TRUSTED,
      };
    }

    const CCS2_VEHICLE: VehicleConnectorCompatibility = {
      status: 'KNOWN',
      supportedConnectors: ['CCS2'],
      source: 'VEHICLE_PROFILE',
    };
    const UNKNOWN_VEHICLE: VehicleConnectorCompatibility = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };

    function stationAtKm(
      id: string,
      km: number,
      opts: { connectorTypes?: Array<'CCS2' | 'TYPE2'>; maxPowerKw?: number | null; tariffPerKwh?: number | null; verified?: boolean } = {}
    ): StationRow {
      return stationRowFixture({
        id,
        name: `Fixture ${id}`,
        networkName: 'Fixture Net',
        latitude: LAT,
        longitude: lonAtKm(km),
        connectorTypes: opts.connectorTypes ?? ['CCS2'],
        maxPowerKw: opts.maxPowerKw === undefined ? 60 : opts.maxPowerKw,
        tariffPerKwh: opts.tariffPerKwh === undefined ? 20 : opts.tariffPerKwh,
        verified: opts.verified,
      });
    }

    function planned(result: CorridorChargingResult) {
      if (result.outcome !== 'STOPS_PLANNED') throw new Error(`expected STOPS_PLANNED, got ${result.outcome}`);
      return result;
    }

    describe('input validation: malformed energy profiles fail closed', () => {
      // Each of these would otherwise turn SOC into NaN (which never compares below the reserve) or
      // leave nothing to decide from, and so read as NOT_REQUIRED.
      const invalid: Array<[string, Record<string, unknown>]> = [
        ['an empty route', { ...route(0) }],
        ['a NaN step net energy', { stepNetEnergyKwh: [10, NaN, 10, 10, 10] }],
        ['an infinite step net energy', { stepNetEnergyKwh: [10, 10, -Infinity, 10, 10] }],
        ['a negative regeneration value', { stepRegenerationKwh: [0, -1, 0, 0, 0] }],
        ['a NaN regeneration value', { stepRegenerationKwh: [0, 0, NaN, 0, 0] }],
        ['omitted regeneration values', { stepRegenerationKwh: undefined }],
        ['omitted step net energy', { stepNetEnergyKwh: undefined }],
        ['step net energy that does not align with the waypoints', { stepNetEnergyKwh: [10, 10, 10] }],
        ['regeneration that does not align with the waypoints', { stepRegenerationKwh: [0, 0, 0, 0, 0, 0] }],
        ['a NaN departure SOC', { departureSocPercent: NaN }],
        ['a departure SOC above 100%', { departureSocPercent: 100.5 }],
        ['a negative departure SOC', { departureSocPercent: -1 }],
        ['a zero usable capacity', { usableBatteryCapacityKwh: 0 }],
        ['a NaN reserve', { safetyMarginPercent: NaN }],
        ['a NaN charging target', { chargingTargetSocPercent: NaN }],
        ['a charging target at the reserve', { chargingTargetSocPercent: RESERVE }],
        ['missing route geometry', { coordinates: undefined }],
        ['a single-point route geometry', { coordinates: [[73, 18]] }],
        ['a NaN route coordinate', { coordinates: [[73, 18], [NaN, 18]] }],
        ['a route geometry beyond the supported latitude', { coordinates: [[73, 18], [73, 81]] }],
      ];

      it.each(invalid)('rejects %s without querying stations', async (_label, override) => {
        const corridor = vi.spyOn(stationRepository, 'findIdsAlongCorridor');

        await expect(
          CorridorFinder.findChargingStops({ ...route(5), ...override, vehicleCompatibility: CCS2_VEHICLE } as never)
        ).rejects.toBeInstanceOf(InvalidEnergyInputError);
        expect(corridor).not.toHaveBeenCalled();
      });

      it('rejects a waypoint with a non-finite or decreasing route distance', async () => {
        const broken = route(5);
        broken.waypoints[1] = { ...broken.waypoints[1], distanceFromStartKm: NaN };
        await expect(
          CorridorFinder.findChargingStops({ ...broken, vehicleCompatibility: CCS2_VEHICLE })
        ).rejects.toThrow(/waypoints\.1\.distanceFromStartKm \(must be a finite number\)/);

        const backwards = route(5);
        backwards.waypoints[2] = { ...backwards.waypoints[2], distanceFromStartKm: 10 };
        await expect(
          CorridorFinder.findChargingStops({ ...backwards, vehicleCompatibility: CCS2_VEHICLE })
        ).rejects.toThrow(/must not decrease/);
      });

      it('reports every issue at once', async () => {
        const error = await CorridorFinder.findChargingStops({
          ...route(5),
          departureSocPercent: NaN,
          stepRegenerationKwh: [0, -2],
          vehicleCompatibility: CCS2_VEHICLE,
        }).catch((e: unknown) => e);

        expect(error).toBeInstanceOf(InvalidEnergyInputError);
        expect((error as InvalidEnergyInputError).issues.map((i) => i.field)).toEqual([
          'departureSocPercent',
          'stepRegenerationKwh',
          'stepRegenerationKwh.1',
        ]);
      });

      it('accepts negative net energy (a descent) and boundary SOC values', async () => {
        const result = await CorridorFinder.findChargingStops({
          ...route([-5, 10], 100, [7, 0]),
          vehicleCompatibility: CCS2_VEHICLE,
        });
        expect(result).toEqual({ outcome: 'NOT_REQUIRED' });
      });
    });

    it('returns NOT_REQUIRED without querying stations when SOC stays above the reserve', async () => {
      const findMany = vi.spyOn(stationRepository, 'findIdsAlongCorridor');
      // 3 steps from 80%: 60, 40, 20 -- never below 15%.
      const result = await CorridorFinder.findChargingStops({ ...route(3), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({ outcome: 'NOT_REQUIRED' });
      expect(findMany).not.toHaveBeenCalled();
    });

    it('selects a reachable station and reports arrival SOC at its own route position', async () => {
      // 5 steps (250 km): SOC 60/40/20/0/-20, so the first breach of the 15% reserve is at 200 km.
      mockStations([
        stationAtKm('mid-step', 125, { connectorTypes: ['CCS2', 'TYPE2'] }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops).toHaveLength(1);
      const stop = result.stops[0];
      expect(stop.station.id).toBe('mid-step');
      expect(stop.routeDistanceKm).toBeCloseTo(125, 3);
      // 80% - 125 km * 0.4 %/km = 30%: neither the breach-point SOC (0%) nor a 5% floor.
      expect(stop.arrivalSocPercent).toBeCloseTo(30, 3);
      expect(stop.connectorType).toBe('CCS2');
      expect(stop.departureSocPercent).toBe(TARGET);
      expect(stop.sequence).toBe(1);
      // A geometric estimate of the distance from the route (the station lies on it).
      expect(stop.distanceFromRouteKm).toBeLessThan(0.05);
      // The charge-time model runs from the stop's own (unrounded) arrival SOC to the policy target.
      expect(stop.chargeTime).toEqual(
        CorridorFinder.estimateChargeTime({
          arrivalSocPercent: stop.arrivalSocPercent,
          targetSocPercent: TARGET,
          usableCapacityKwh: CAPACITY_KWH,
          stationPowerKw: 60,
        })
      );
      // From 125 km at 80%, 125 km remain = 50%, so 30% at the destination.
      expect(result.finalArrivalSocPercent).toBeCloseTo(30, 3);
    });

    it('never selects a station beyond the reachability point, whatever its ranking', async () => {
      // Breach at 200 km. At 180 km the arrival would be 12% (< 15%); 230 km is past the breach.
      mockStations([
        stationAtKm('reachable-slow', 100, { maxPowerKw: 30 }),
        stationAtKm('below-reserve-fast', 180, { maxPowerKw: 150 }),
        stationAtKm('past-breach-fastest', 230, { maxPowerKw: 350 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.station.id)).toEqual(['reachable-slow']);
      expect(result.stops[0].arrivalSocPercent).toBeCloseTo(40, 3);
    });

    it('returns NO_COMPATIBLE_REACHABLE_STATION without selecting a rejected candidate', async () => {
      mockStations([
        stationAtKm('below-reserve', 180),
        stationAtKm('past-breach', 230),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        rejected: {
          incompatibleConnector: 0,
          unreachableWithReserve: 2,
          missingPowerData: 0,
          missingConnectorData: 0,
        },
      });
    });

    it('treats a departure below the reserve as unreachable rather than flooring SOC', async () => {
      mockStations([stationAtKm('near-start', 10)]);

      const result = await CorridorFinder.findChargingStops({ ...route(2, 12), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
    });

    it('never selects a station without a compatible connector', async () => {
      mockStations([
        stationAtKm('type2-only-fast', 125, { connectorTypes: ['TYPE2'], maxPowerKw: 350 }),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
      if (result.outcome === 'NO_COMPATIBLE_REACHABLE_STATION') {
        expect(result.rejected.incompatibleConnector).toBe(1);
      }
    });

    it('selects a compatible lower-power station over an incompatible faster one', async () => {
      mockStations([
        stationAtKm('type2-only-fast', 125, { connectorTypes: ['TYPE2'], maxPowerKw: 350 }),
        stationAtKm('ccs2-slow', 100, { connectorTypes: ['CCS2'], maxPowerKw: 50 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.station.id)).toEqual(['ccs2-slow']);
      expect(result.stops[0].connectorType).toBe('CCS2');
      expect(result.rejected.incompatibleConnector).toBe(1);
    });

    it('prioritizes higher power among reachable compatible stations', async () => {
      mockStations([
        stationAtKm('slow', 100, { maxPowerKw: 22 }),
        stationAtKm('fast', 100, { maxPowerKw: 120 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.station.id)).toEqual(['fast']);
      expect(result.stops[0].station.maxPowerKw).toBe(120);
    });

    describe('ranking: the latest useful stop, power as a tie-breaker', () => {
      it('does not choose a trivial early top-up because its power is higher (review C1)', async () => {
        // 250 km from 80%: SOC 80 - 0.4 * d, breaching the 15% reserve at 162.5 km. The 150 kW stations
        // at 3/6/9 km arrive at 78.8/77.6/76.4% (a <= 3.6% top-up); the 60 kW station at 150 km arrives
        // at 20% and, charged to 80%, reaches the destination at 40%. Ranking by power picked km 9 and
        // then still needed the km 150 stop.
        mockStations([
          stationAtKm('fast-km3', 3, { maxPowerKw: 150 }),
          stationAtKm('fast-km6', 6, { maxPowerKw: 150 }),
          stationAtKm('fast-km9', 9, { maxPowerKw: 150 }),
          stationAtKm('slow-km150', 150, { maxPowerKw: 60 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([['slow-km150', expect.closeTo(20, 3)]]);
        expect(result.finalArrivalSocPercent).toBeCloseTo(40, 3);
      });

      it('prefers the later stop even when an earlier, faster one would also complete the trip', async () => {
        // From 100 km (40% -> 80%) the destination is reached at 20%; from 150 km at 40%.
        mockStations([
          stationAtKm('fast-km100', 100, { maxPowerKw: 150 }),
          stationAtKm('slow-km150', 150, { maxPowerKw: 60 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => s.station.id)).toEqual(['slow-km150']);
      });

      it('never prefers a later station that arrives below the reserve or lies past the breach', async () => {
        // Breach at 162.5 km: km 165 arrives at 14% and km 200 lies past the breach, whatever their power.
        mockStations([
          stationAtKm('reachable', 120, { maxPowerKw: 22 }),
          stationAtKm('below-reserve', 165, { maxPowerKw: 350 }),
          stationAtKm('past-breach', 200, { maxPowerKw: 350 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([['reachable', expect.closeTo(32, 3)]]);
        // From 120 km at 80%, 130 km remain = 52%.
        expect(result.finalArrivalSocPercent).toBeCloseTo(28, 3);
      });

      it('skips a later stop whose charge does not move the next reserve breach forward', async () => {
        // Steps (50 km, 1 kWh = 2%): 0.25, 0.75, two descents (net -3 = 1 - 4, net -5 = 2 - 7), then
        // 10, 10, 10, 9.7. Uncharged from 80%: 79.5 (Y, 50 km) / 78 (X, 100 km) / 84 / 94 / 74 / 54 / 34
        // / 14.6, breaching at ~399 km.
        // Charged at X (78 -> 80%): the first descent starts at 80% -> 86%; the second starts above 85%
        // and loses its credit -> 82% (uncharged: 94%), breaching earlier at ~368 km. No progress.
        // Charged at Y (79.5 -> 80%): 78.5 / 84.5 / 94.5 (both descents start at or below 85%) / 74.5 /
        // 54.5 / 34.5 / 15.1 at the destination. "Latest" alone (or power) would pick X and then fail.
        mockStations([
          stationAtKm('Y', 50, { maxPowerKw: 50 }),
          stationAtKm('X', 100, { maxPowerKw: 150 }),
        ]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([0.25, 0.75, -3, -5, 10, 10, 10, 9.7], 80, [0, 0, 4, 7, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([['Y', expect.closeTo(79.5, 3)]]);
        expect(result.finalArrivalSocPercent).toBeCloseTo(15.1, 3);
      });
    });

    it('counts consumption right after a recharge when planning a second stop', async () => {
      // 8 steps (400 km). Leg 1 breaches at 200 km, so only s1 (150 km, arrival 20%) qualifies.
      // Leg 2 starts at 150 km with 80%: SOC(d) = 80 - 0.4 * (d - 150), breaching at 350 km.
      //   s2 at 300 km -> 20% (reachable); s2-fast at 330 km -> 8% (below the reserve).
      // Skipping the 150->200 km segment after charging would show s2-fast at 28% and pick it.
      mockStations([
        stationAtKm('s1', 150),
        stationAtKm('s2', 300, { maxPowerKw: 60 }),
        stationAtKm('s2-fast', 330, { maxPowerKw: 150 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(8), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => [s.station.id, s.sequence, s.arrivalSocPercent])).toEqual([
        ['s1', 1, expect.closeTo(20, 3)],
        ['s2', 2, expect.closeTo(20, 3)],
      ]);
      // From 300 km at 80%, 100 km remain = 40%, so 40% at the destination.
      expect(result.finalArrivalSocPercent).toBeCloseTo(40, 3);
      // s2-fast was unreachable from s1, but is reachable (68%) on the final leg after s2.
      expect(result.rejected.unreachableWithReserve).toBe(0);
    });

    describe('post-charge regeneration containment', () => {
      // Steps are 50 km on a 50 kWh pack, so 1 kWh = 2% SOC. A step's energy without regeneration
      // credit is net + regeneration. The model checks the throttling threshold (85%) at the START of a
      // step; after a charge, a step that starts above it gets no regeneration credit at all.

      // 3 flat, two steep descents (net -5 kWh = 2 kWh driving - 7 kWh regeneration), then 5 flat.
      // Leg 1 from 80% (model energy, unchanged): 60/40/20/30/40/20/0, breach at 350 km: only s1
      // (150 km, 20%) is reachable.
      // Leg 2 from s1 at 80%: the first descent starts at 80% (<= 85%) and keeps its credit: 90%. The
      // second starts at 90% (> 85%): 2 kWh without credit -> 86%. Then 66/46/26 (400 km)/6 (450 km).
      //   s3 at 400 km: 26%.  s2 at 445 km: 26 - 18 = 8%, below the reserve.
      // Zeroing only the negative net would give 90% -> s3 30%; no containment 100% -> s3 40%, s2 22%.
      const descentNet = [10, 10, 10, -5, -5, 10, 10, 10, 10, 10];
      const descentRegen = [0, 0, 0, 7, 7, 0, 0, 0, 0, 0];

      it('removes the credit of a post-charge descent with negative net that starts above 85%', async () => {
        mockStations([
          stationAtKm('s1', 150),
          stationAtKm('s3', 400, { maxPowerKw: 60 }),
          stationAtKm('s2', 445, { maxPowerKw: 150 }),
        ]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route(descentNet, 80, descentRegen),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([
          ['s1', expect.closeTo(20, 3)],
          ['s3', expect.closeTo(26, 3)],
        ]);
        // From s3 at 80%: 100 km remain = 40%.
        expect(result.finalArrivalSocPercent).toBeCloseTo(40, 3);
      });

      it('rejects the second station when the contained replay cannot reach it, and emits no partial plan', async () => {
        mockStations([
          stationAtKm('s1', 150),
          stationAtKm('s2', 445, { maxPowerKw: 150 }),
        ]);

        const result = await CorridorFinder.findChargingStops({
          ...route(descentNet, 80, descentRegen),
          vehicleCompatibility: CCS2_VEHICLE,
        });

        // s1 would be a confirmed stop, but no complete chain reaches the destination (DEC-052): it is
        // listed as a candidate (PLAN_INCOMPLETE) with its SOC from the start, never as a partial plan.
        expect(result.outcome).toBe('COMPATIBILITY_UNKNOWN');
        if (result.outcome !== 'COMPATIBILITY_UNKNOWN') return;
        expect(result.candidates.map((c) => [c.station.id, c.connectorEvidence, c.reasons])).toEqual([
          ['s1', 'VERIFIED_MATCH', ['PLAN_INCOMPLETE']],
        ]);
        expect(result.candidates[0].arrivalSocPercent).toBeCloseTo(20, 3);
        // s2 is not reachable from the start without charging.
        expect(result.rejected.unreachableWithReserve).toBe(1);
      });

      it('removes the credit of a post-charge mild descent whose net stays positive, starting above 85%', async () => {
        // Step 4 is a steep descent (net -5 = 2 - 7); step 5 a mild one (net +2 kWh = 5 kWh driving -
        // 3 kWh regeneration). Leg 1 from 80%: 60/40/20/30/26/6, breach at 300 km: only s1 (150 km, 20%).
        // Leg 2 from s1 at 80%: step 4 starts at 80% -> 90%. Step 5 starts at 90% (> 85%): 5 kWh without
        // credit -> 80% (keeping the credit: 2 kWh -> 86%). Then 60/40/20 (400 km)/0: s2 arrives at 20%.
        // Keeping the credit, or zeroing only negative net energy, would give s2 26%.
        mockStations([stationAtKm('s1', 150), stationAtKm('s2', 400)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([10, 10, 10, -5, 2, 10, 10, 10, 10], 80, [0, 0, 0, 7, 3, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([
          ['s1', expect.closeTo(20, 3)],
          ['s2', expect.closeTo(20, 3)],
        ]);
        // From s2 at 80%: 50 km remain = 20% -> 60%.
        expect(result.finalArrivalSocPercent).toBeCloseTo(60, 3);
      });

      it('credits a post-charge step that starts at or below 85% in full, as the model does, capped at 100%', async () => {
        // Leg 1 from 80%: 60/40/20, descent (net -15 = 5 - 20) +30% -> 50, then 30/10: only s1 (150 km).
        // Leg 2 from s1 at 80%: the descent starts at 80% (<= 85%), so it keeps its full credit although
        // it would end at 110%; SOC is capped at 100%. Then 80/60/40/20 (400 km)/0: s2 arrives at 20%.
        // Removing the credit here would give 70% and leave s2 unreachable; no cap would give 30%.
        mockStations([stationAtKm('s1', 150), stationAtKm('s2', 400)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([10, 10, 10, -15, 10, 10, 10, 10, 10], 80, [0, 0, 0, 20, 0, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([
          ['s1', expect.closeTo(20, 3)],
          ['s2', expect.closeTo(20, 3)],
        ]);
        // From s2 at 80%: 50 km remain = 20% -> 60%.
        expect(result.finalArrivalSocPercent).toBeCloseTo(60, 3);
      });

      it('keeps the energy model regeneration before any charge, capped at 100%', async () => {
        // From 95% (> 85%), the first descent (net -5 = 2 - 7) is the model figure for this very SOC,
        // so it is used unchanged: +10% capped at 100% (not 105%). Then 80/60/40/20/0.
        mockStations([stationAtKm('after-descent', 250)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([-5, 10, 10, 10, 10, 10], 95, [7, 0, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        // Uncapped would be 25%; removing the credit before a charge would be 11% (unreachable).
        expect(result.stops.map((s) => [s.station.id, s.arrivalSocPercent])).toEqual([['after-descent', expect.closeTo(20, 3)]]);
      });

      it('rejects step energy that does not align with the waypoints', async () => {
        await expect(
          CorridorFinder.findChargingStops({
            ...route(5),
            stepRegenerationKwh: [0, 0],
            vehicleCompatibility: CCS2_VEHICLE,
          })
        ).rejects.toThrow(/must align with waypoints/);
      });
    });

    describe('eligibility: missing data is not incompatibility', () => {
      it('lists a station without connector facts as an unconfirmed candidate, never as incompatible', async () => {
        mockStations([stationAtKm('no-connectors', 100, { connectorTypes: [] })]);

        const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

        expect(result).toMatchObject({
          outcome: 'COMPATIBILITY_UNKNOWN',
          candidates: [{ connectorEvidence: 'NO_CONNECTOR_DATA', reasons: ['CONNECTOR_DATA_UNVERIFIED'] }],
          rejected: { incompatibleConnector: 0, missingConnectorData: 0, unreachableWithReserve: 0 },
        });
      });

      it('recommends a compatible, reachable station whose tariff is unknown (its cost stays unknown)', async () => {
        // An unknown tariff is not a safety criterion: the canonical stop allows it with cost null (DEC-051).
        mockStations([
          stationAtKm('no-tariff', 125, { tariffPerKwh: null }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => s.station.id)).toEqual(['no-tariff']);
        expect(result.stops[0].station).not.toHaveProperty('tariffPerKwh');
        expect(result.rejected).toEqual({
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 0,
          missingConnectorData: 0,
        });
      });

      it('keeps candidates whose power, tariff and connectors are unknown when compatibility is unknown', async () => {
        mockStations([
          stationAtKm('sparse', 125, { connectorTypes: [], maxPowerKw: null, tariffPerKwh: null }),
        ]);

        const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: UNKNOWN_VEHICLE });

        expect(result.outcome).toBe('COMPATIBILITY_UNKNOWN');
        if (result.outcome !== 'COMPATIBILITY_UNKNOWN') return;
        expect(result.candidates).toHaveLength(1);
        expect(result.candidates[0].station).toMatchObject({
          id: 'sparse',
          connectorTypes: [],
          maxPowerKw: null,
          // No availability observation: UNKNOWN, never assumed.
          availability: { state: 'UNKNOWN', freshness: 'UNKNOWN', provenance: null },
        });
        expect(result.candidates[0].arrivalSocPercent).toBeCloseTo(30, 3);
        // Missing power or connector facts are not rejections of a candidate.
        expect(result.rejected).toEqual({
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 0,
          missingConnectorData: 0,
        });
      });
    });

    it('keeps unknown connector compatibility explicit: candidates only, no assumed connector', async () => {
      mockStations([
        stationAtKm('candidate', 125, { connectorTypes: ['TYPE2', 'CCS2'] }),
        stationAtKm('past-breach', 230),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: UNKNOWN_VEHICLE });

      expect(result.outcome).toBe('COMPATIBILITY_UNKNOWN');
      if (result.outcome !== 'COMPATIBILITY_UNKNOWN') return;
      expect(result.candidates).toHaveLength(1);
      const candidate = result.candidates[0];
      expect(candidate.station.id).toBe('candidate');
      expect(candidate.arrivalSocPercent).toBeCloseTo(30, 3);
      expect(candidate).not.toHaveProperty('connectorType');
      expect(result.rejected).toEqual({
        incompatibleConnector: 0,
        unreachableWithReserve: 1,
        missingPowerData: 0,
        missingConnectorData: 0,
      });
    });

    it('never recommends a station whose power is UNKNOWN (no charge time can be computed)', async () => {
      mockStations([stationAtKm('unknown-power', 100, { maxPowerKw: null })]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        rejected: {
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 1,
          missingConnectorData: 0,
        },
      });
    });

    describe('policy values (DEC-051)', () => {
      // route(5) from 80%: SOC 80 - 0.4 * d, breaching the 15% reserve at 162.5 km.
      const stationsAt = (...kms: number[]) =>
        mockStations(kms.map((km) => stationAtKm(`km${km}`, km)));

      it('charges every stop to the policy charging target, 70% as configured by default', async () => {
        stationsAt(150);
        const result = planned(
          await CorridorFinder.findChargingStops({ ...route(5), chargingTargetSocPercent: 70, vehicleCompatibility: CCS2_VEHICLE })
        );

        expect(result.stops.map((s) => [s.station.id, s.departureSocPercent])).toEqual([['km150', 70]]);
        expect(result.stops[0].chargeTime).toEqual(
          CorridorFinder.estimateChargeTime({ arrivalSocPercent: result.stops[0].arrivalSocPercent, targetSocPercent: 70, usableCapacityKwh: CAPACITY_KWH, stationPowerKw: 60 })
        );
        // From 150 km at 70%, 100 km remain = 40%.
        expect(result.finalArrivalSocPercent).toBeCloseTo(30, 3);
      });

      it('plans differently for different charging targets on the same route', async () => {
        stationsAt(150);
        const at90 = planned(
          await CorridorFinder.findChargingStops({ ...route(5), chargingTargetSocPercent: 90, vehicleCompatibility: CCS2_VEHICLE })
        );
        expect(at90.stops[0].departureSocPercent).toBe(90);
        expect(at90.finalArrivalSocPercent).toBeCloseTo(50, 3);

        // Charged to only 50% at 150 km, the destination would be reached at 10%: a second stop is needed
        // and none lies after 150 km. No partial plan is emitted (DEC-052): km150 is a candidate.
        stationsAt(150);
        const at50 = await CorridorFinder.findChargingStops({ ...route(5), chargingTargetSocPercent: 50, vehicleCompatibility: CCS2_VEHICLE });
        expect(at50).toMatchObject({ outcome: 'COMPATIBILITY_UNKNOWN', candidates: [{ station: { id: 'km150' }, reasons: ['PLAN_INCOMPLETE'] }] });

        expect(at90.stops[0].chargeTime.minimumSeconds).toBeGreaterThan(
          CorridorFinder.estimateChargeTime({ arrivalSocPercent: 20, targetSocPercent: 70, usableCapacityKwh: CAPACITY_KWH, stationPowerKw: 60 })
            .minimumSeconds
        );
      });

      it('moves the reachability limit with the policy reserve', async () => {
        // km140 arrives at 24%, km155 at 18%. With a 15% reserve km155 is reachable and latest; with a
        // 20% reserve (breach at 150 km) it arrives below the reserve and past the breach.
        stationsAt(140, 155);
        const at15 = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));
        expect(at15.stops.map((s) => s.station.id)).toEqual(['km155']);

        stationsAt(140, 155);
        const at20 = planned(
          await CorridorFinder.findChargingStops({ ...route(5), safetyMarginPercent: 20, vehicleCompatibility: CCS2_VEHICLE })
        );
        expect(at20.stops.map((s) => s.station.id)).toEqual(['km140']);
      });
    });

    it('ignores stations outside the corridor search distance', async () => {
      const farAway = stationRowFixture({
        id: 'far-away',
        name: 'Fixture far away',
        networkName: 'Fixture Net',
        latitude: LAT + 1, // ~110 km off the route
        longitude: lonAtKm(100),
        connectorTypes: ['CCS2'],
        maxPowerKw: 60,
        tariffPerKwh: 20,
      });
      mockStations([farAway]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
    });

    it('distinguishes a successful empty station query from a failed one', async () => {
      const none = {
        incompatibleConnector: 0,
        unreachableWithReserve: 0,
        missingPowerData: 0,
        missingConnectorData: 0,
      };
      mockStations([]);
      const empty = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });
      // A successful query with no stations: the answer is "none reachable", with nothing rejected.
      expect(empty).toEqual({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', rejected: none });

      // With unknown compatibility the same empty query is an empty candidate list, never incompatibility.
      mockStations([]);
      const emptyUnknown = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: UNKNOWN_VEHICLE });
      expect(emptyUnknown).toEqual({ outcome: 'COMPATIBILITY_UNKNOWN', candidates: [], rejected: none });

      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockRejectedValueOnce(new Error('db down'));
      const failed = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });
      expect(failed).toEqual({ outcome: 'FAILED', code: 'CHARGER_DATA_UNAVAILABLE' });
    });

    it('counts candidates past the breach as unreachable when compatibility is unknown', async () => {
      mockStations([stationAtKm('a', 180), stationAtKm('b', 230)]);
      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: UNKNOWN_VEHICLE });
      expect(result).toEqual({
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [],
        rejected: { incompatibleConnector: 0, unreachableWithReserve: 2, missingPowerData: 0, missingConnectorData: 0 },
      });
    });

    it('reports a failed PostGIS corridor query as FAILED without falling back to all stations', async () => {
      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockRejectedValueOnce(new Error('postgis down'));
      const findMany = vi.spyOn(stationRepository, 'findMany');
      const findManyByIds = vi.spyOn(stationRepository, 'findManyByIds');

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({ outcome: 'FAILED', code: 'CHARGER_DATA_UNAVAILABLE' });
      expect(findMany).not.toHaveBeenCalled();
      expect(findManyByIds).not.toHaveBeenCalled();
    });

    it('queries along the simplified route with a buffer covering the corridor and the simplification', async () => {
      const station = stationAtKm('corridor-hit', 100);
      const corridor = vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce([{ id: station.id }]);
      vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce([station]);
      const findMany = vi.spyOn(stationRepository, 'findMany');
      const params = route(5);

      const result = planned(await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.station.id)).toEqual(['corridor-hit']);
      const line = simplifyForQuery(buildPolyline(params.coordinates));
      expect(corridor).toHaveBeenCalledWith(
        JSON.stringify({ type: 'LineString', coordinates: line.points }),
        corridorQueryBufferMeters(25_000, line),
      );
      expect(corridorQueryBufferMeters(25_000, line)).toBeGreaterThan(25_000 + line.maxDeviationMeters);
      // No all-stations fallback exists.
      expect(findMany).not.toHaveBeenCalled();
    });
  });
});

describe('B2 + B3: verification, route geometry and candidates (DEC-052)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const NOW = new Date('2026-10-13T10:00:00.000Z');
  const CAPACITY_KWH = 50;
  const START: [number, number] = [73, 18];
  const CCS2: VehicleConnectorCompatibility = { status: 'KNOWN', supportedConnectors: ['CCS2'], source: 'USER_ENTERED' };
  const UNKNOWN: VehicleConnectorCompatibility = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };
  const TRUST_ONLY: PlannerVerification = { connectorTrust: { trustedSources: ['OCPI'] }, now: NOW };
  const TRUSTED: PlannerVerification = { ...TRUST_ONLY, accessVerifier: () => 'VERIFIED' };
  /** Approximate metre offsets for building test shapes (the planner itself works on the sphere). */
  const offset = ([lng, lat]: [number, number], eastM: number, northM: number): [number, number] => [
    lng + eastM / (111_195 * Math.cos((lat * Math.PI) / 180)),
    lat + northM / 111_195,
  ];

  /**
   * A plan over `coordinates` whose energy steps end at `ends` (coordinate, provider km). Every step
   * uses 0.2 kWh per provider km (0.4 %/km on a 50 kWh pack).
   */
  function plan(coordinates: [number, number][], ends: Array<{ at: [number, number]; km: number }>, departureSoc: number) {
    const energies = ends.map((e, i) => (e.km - (i === 0 ? 0 : ends[i - 1].km)) * 0.2);
    return {
      coordinates,
      waypoints: ends.map((e): RouteWaypoint => ({
        latitude: e.at[1],
        longitude: e.at[0],
        elevationMeters: null,
        distanceFromStartKm: e.km,
        estimatedSocPercent: 0,
        speedKmh: 80,
      })),
      stepNetEnergyKwh: energies,
      stepRegenerationKwh: energies.map(() => 0),
      departureSocPercent: departureSoc,
      usableBatteryCapacityKwh: CAPACITY_KWH,
      safetyMarginPercent: 15,
      chargingTargetSocPercent: 70,
    };
  }
  const station = (id: string, at: [number, number], opts: { verified?: boolean; maxPowerKw?: number | null } = {}) =>
    stationRowFixture({
      id,
      name: `Fixture ${id}`,
      networkName: 'Fixture Net',
      latitude: at[1],
      longitude: at[0],
      connectorTypes: ['CCS2'],
      maxPowerKw: opts.maxPowerKw === undefined ? 60 : opts.maxPowerKw,
      tariffPerKwh: null,
      verified: opts.verified,
    });
  const serve = (rows: StationRow[]) => {
    vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce(rows.map((r) => ({ id: r.id })));
    vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce(rows);
  };
  /** A straight 250 km route along latitude 18 with 50 km steps (0.01 deg of longitude per provider km). */
  const straight = (departureSoc = 80, moveBoundary?: number) => {
    const at = (km: number): [number, number] => [73 + km / 100, 18];
    const ends = [50, 100, 150, 200, 250].map((km) => ({ at: at(km), km }));
    // A step end that does not lie on the route geometry (as some providers may report step locations).
    if (moveBoundary !== undefined) ends[moveBoundary] = { ...ends[moveBoundary], at: offset(ends[moveBoundary].at, 0, 450) };
    return { at, params: plan([START, ...[50, 100, 150, 200, 250].map(at)], ends, departureSoc) };
  };

  describe('production defaults confirm no stop', () => {
    it('keeps a reachable station a candidate with known vehicle connectors and a verified-looking label', async () => {
      const { at, params } = straight();
      // An OCPI label with verification dates is still unverified: production trusts no source.
      serve([station('s150', at(150))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2 });

      expect(result).toMatchObject({
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [
          {
            station: { id: 's150' },
            connectorEvidence: 'UNVERIFIED',
            reasons: ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED'],
          },
        ],
      });
    });

    it('never confirms a verified connector match while access is unverified', async () => {
      const { at, params } = straight();
      serve([station('s150', at(150))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUST_ONLY });

      expect(result).toMatchObject({
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [{ connectorEvidence: 'VERIFIED_MATCH', reasons: ['ACCESS_ROUTE_UNVERIFIED'] }],
      });
    });

    it('keeps USER_REPORTED connector data unverified even when a source is trusted', async () => {
      const { at, params } = straight();
      serve([station('s150', at(150), { verified: false })]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUSTED });

      expect(result).toMatchObject({
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [{ connectorEvidence: 'UNVERIFIED', reasons: ['CONNECTOR_DATA_UNVERIFIED'] }],
      });
    });

    it('confirms a stop only when connector data and access are both verified', async () => {
      const { at, params } = straight();
      serve([station('s150', at(150))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUSTED });

      expect(result).toMatchObject({ outcome: 'STOPS_PLANNED', stops: [{ station: { id: 's150' }, connectorType: 'CCS2' }] });
    });
  });

  it('places a station on a curved route that the straight chord between step ends would miss', async () => {
    // A U-shaped route (100 km east, 100 km north, 100 km west) that is ONE energy step of 300 km.
    const route: [number, number][] = [START, offset(START, 100_000, 0), offset(START, 100_000, 100_000), offset(START, 0, 100_000)];
    const params = plan(route, [{ at: route[3], km: 300 }], 80);
    const near = offset(START, 102_000, 50_000);
    serve([station('bend', near)]);

    const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: UNKNOWN });

    if (result.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error(`expected candidates, got ${result.outcome}`);
    const [candidate] = result.candidates;
    expect(candidate.station.id).toBe('bend');
    expect(candidate.distanceFromRouteKm).toBeCloseTo(2, 1);
    // Half way along the route: 150 of the step's 300 provider km; arrival 80 - 0.4 x 150 = 20%.
    expect(Math.abs(candidate.routeDistanceKm - 150)).toBeLessThan(1);
    expect(Math.abs(candidate.arrivalSocPercent - 20)).toBeLessThan(0.5);
    // The chord between the step ends runs ~100 km from the station: outside the 25 km corridor.
    const chordKm = projectOntoSegment(near, route[0], route[3]).distanceMeters / 1000;
    expect(chordKm).toBeGreaterThan(25);
  });

  describe('ambiguous route positions (out-and-back)', () => {
    // Out 60 provider km east, then back 60 km on a carriageway 30 m north. Departing at 55%, the
    // reserve (15%) is breached at 100 km.
    const delta = 30;
    const at = (km: number, back = false): [number, number] => offset([73 + km / 100, 18], 0, back ? delta : 0);
    const coordinates: [number, number][] = [START, at(30), at(60), at(60, true), at(30, true), at(0, true)];
    const ends = [
      { at: at(30), km: 30 },
      { at: at(60, true), km: 60 },
      { at: at(30, true), km: 90 },
      { at: at(0, true), km: 120 },
    ];

    it('uses the lowest SOC over both passes and never confirms the stop, even fully verified', async () => {
      serve([station('turn', offset([73.55, 18], 0, delta / 2))]);
      const result = await CorridorFinder.findChargingStops({ ...plan(coordinates, ends, 55), vehicleCompatibility: CCS2, verification: TRUSTED });

      if (result.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error(`expected candidates, got ${result.outcome}`);
      const [candidate] = result.candidates;
      expect(candidate.reasons).toEqual(['ROUTE_POSITION_AMBIGUOUS']);
      expect(candidate.connectorEvidence).toBe('VERIFIED_MATCH');
      // Passes at 55 km (33%) and 65 km (29%): the arrival SOC is the lower one, at the later pass.
      expect(candidate.arrivalSocPercent).toBeCloseTo(29, 1);
      expect(candidate.routeDistanceKm).toBeCloseTo(65, 0);
    });

    it('treats an ambiguous station as unreachable when its later pass lies past the breach', async () => {
      // Passes at 10 km and 110 km: the later one is beyond the 100 km breach.
      serve([station('start', offset([73.1, 18], 0, delta / 2))]);
      const result = await CorridorFinder.findChargingStops({ ...plan(coordinates, ends, 55), vehicleCompatibility: CCS2, verification: TRUSTED });

      expect(result).toMatchObject({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', rejected: { unreachableWithReserve: 1 } });
    });
  });

  describe('estimated route positions (step ends off the route geometry)', () => {
    it('marks every candidate ROUTE_POSITION_ESTIMATED and never confirms a stop, even fully verified', async () => {
      const { at, params } = straight(80, 1); // the 100 km step end lies 450 m off the line
      serve([station('s60', at(60)), station('s160', at(160))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUSTED });

      if (result.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error(`expected candidates, got ${result.outcome}`);
      expect(result.candidates.map((c) => [c.station.id, c.reasons])).toEqual([
        ['s60', ['ROUTE_POSITION_ESTIMATED']],
        ['s160', ['ROUTE_POSITION_ESTIMATED']],
      ]);
    });

    it('uses the lowest SOC over the whole span between aligned step ends, never the interpolated point', async () => {
      const { at, params } = straight(80, 1); // anchors at 0, 50, 150, 200, 250 km
      serve([station('s75', at(75))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUSTED });

      if (result.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error(`expected candidates, got ${result.outcome}`);
      // s75 may lie anywhere between 50 and 150 km: SOC 60 -> 20%. Reported arrival is 20%, not 50%.
      expect(result.candidates[0].arrivalSocPercent).toBeCloseTo(20, 3);
    });

    it('treats a station as unreachable when its possible span reaches past the breach', async () => {
      const { at, params } = straight(80, 2); // anchors at 0, 50, 100, 200, 250 km; breach at 162.5 km
      // s140 truly arrives at 24%, but it may lie anywhere between 100 and 200 km.
      serve([station('s140', at(140))]);
      const result = await CorridorFinder.findChargingStops({ ...params, vehicleCompatibility: CCS2, verification: TRUSTED });

      expect(result).toMatchObject({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', rejected: { unreachableWithReserve: 1 } });
    });
  });
});
