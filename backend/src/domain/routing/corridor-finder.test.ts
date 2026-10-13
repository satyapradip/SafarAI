import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CorridorFinder,
  type AvailableCorridorChargingResult,
  type CorridorChargingResult,
} from './corridor-finder.js';
import type { RouteWaypoint, VehicleConnectorCompatibility } from '@safarai/types';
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
}): StationRow {
  const now = new Date('2026-01-01T00:00:00.000Z');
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
    lastVerifiedAt: null,
    expiresAt: null,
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
      sourceType: 'USER_REPORTED',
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

  describe('calculateBmsChargeTimeAndCost', () => {
    it('should compute non-linear BMS charging duration with 1.35x taper factor above 60% SOC', () => {
      // 60 kWh battery, charging from 20% to 80% on 60 kW DC charger at ₹20/kWh
      // Bulk: 20% to 60% = 40% = 24 kWh -> 24 / 60 = 0.4 hrs (24 mins)
      // Taper: 60% to 80% = 20% = 12 kWh -> (12 / 60) * 1.35 = 0.27 hrs (16.2 mins)
      // Overhead: 5 mins
      // Total minutes ~ 24 + 16.2 + 5 = 45.2 -> 45 mins
      const result = CorridorFinder.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: 20,
        targetSocPercent: 80,
        usableCapacityKwh: 60,
        chargerPowerKw: 60,
        tariffPerKwh: 20,
      });

      expect(result.energyDeliveredKwh).toBe(36); // 60% of 60 kWh = 36 kWh
      expect(result.estimatedMinutes).toBe(45);
      expect(result.estimatedCost).toBe(720); // 36 kWh * 20 = 720
    });

    it('should demonstrate that taper phase takes longer per kWh than bulk phase', () => {
      const bulkResult = CorridorFinder.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: 40,
        targetSocPercent: 60,
        usableCapacityKwh: 50,
        chargerPowerKw: 50,
        tariffPerKwh: 18,
      });

      const taperResult = CorridorFinder.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: 60,
        targetSocPercent: 80,
        usableCapacityKwh: 50,
        chargerPowerKw: 50,
        tariffPerKwh: 18,
      });

      // Both deliver 10 kWh (20% of 50 kWh)
      expect(bulkResult.energyDeliveredKwh).toBe(10);
      expect(taperResult.energyDeliveredKwh).toBe(10);

      // Taper phase must take longer due to cell polarization
      expect(taperResult.estimatedMinutes).toBeGreaterThan(bulkResult.estimatedMinutes);
    });

    it('should handle arrival SOC above 60% cleanly', () => {
      const result = CorridorFinder.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: 70,
        targetSocPercent: 80,
        usableCapacityKwh: 60,
        chargerPowerKw: 120,
        tariffPerKwh: 22,
      });

      expect(result.energyDeliveredKwh).toBe(6); // 10% of 60 kWh
      expect(result.estimatedMinutes).toBeGreaterThanOrEqual(15); // Min floor
      expect(result.estimatedCost).toBe(132); // 6 * 22
    });
  });

  describe('findChargingStops', () => {
    // Deterministic fixture route (NOT real geography): due east along latitude 18 from longitude 73.
    // Each step is 50 km (0.5 deg) and uses 10 kWh, i.e. 20% of a 50 kWh pack (0.4 %/km).
    const LAT = 18;
    const ORIGIN = { latitude: LAT, longitude: 73 };
    const CAPACITY_KWH = 50;
    const RESERVE = 15;
    const lonAtKm = (km: number) => 73 + km / 100;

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
        origin: ORIGIN,
        waypoints,
        stepNetEnergyKwh: energies,
        stepRegenerationKwh: regeneration ?? energies.map(() => 0),
        departureSocPercent: departureSoc,
        usableBatteryCapacityKwh: CAPACITY_KWH,
        safetyMarginPercent: RESERVE,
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
      opts: { connectorTypes?: Array<'CCS2' | 'TYPE2'>; maxPowerKw?: number | null; tariffPerKwh?: number | null } = {}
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
        ['a NaN origin', { origin: { latitude: NaN, longitude: 73 } }],
      ];

      it.each(invalid)('rejects %s without querying stations', async (_label, override) => {
        const findMany = vi.spyOn(stationRepository, 'findMany');

        await expect(
          CorridorFinder.findChargingStops({ ...route(5), ...override, vehicleCompatibility: CCS2_VEHICLE } as never)
        ).rejects.toBeInstanceOf(InvalidEnergyInputError);
        expect(findMany).not.toHaveBeenCalled();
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
      const findMany = vi.spyOn(stationRepository, 'findMany');
      // 3 steps from 80%: 60, 40, 20 -- never below 15%.
      const result = await CorridorFinder.findChargingStops({ ...route(3), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({ outcome: 'NOT_REQUIRED' });
      expect(findMany).not.toHaveBeenCalled();
    });

    it('selects a reachable station and reports arrival SOC at its own route position', async () => {
      // 5 steps (250 km): SOC 60/40/20/0/-20, so the first breach of the 15% reserve is at 200 km.
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('mid-step', 125, { connectorTypes: ['CCS2', 'TYPE2'] }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops).toHaveLength(1);
      const stop = result.stops[0];
      expect(stop.stationId).toBe('mid-step');
      expect(stop.routeDistanceKm).toBe(125);
      // 80% - 125 km * 0.4 %/km = 30%: neither the breach-point SOC (0%) nor a 5% floor.
      expect(stop.arrivalSocPercent).toBe(30);
      expect(stop.connectorType).toBe('CCS2');
      expect(stop.targetSocPercent).toBe(80);
      expect(stop.departureSocPercent).toBe(80);
      expect(stop.sequence).toBe(1);
      expect(stop.detourDistanceKm).toBe(0);
      // Charging-target behaviour unchanged: the BMS model runs from the stop's own arrival SOC.
      const bms = CorridorFinder.calculateBmsChargeTimeAndCost({
        arrivalSocPercent: 30,
        targetSocPercent: 80,
        usableCapacityKwh: CAPACITY_KWH,
        chargerPowerKw: 60,
        tariffPerKwh: 20,
      });
      expect(stop.estimatedChargeMinutes).toBe(bms.estimatedMinutes);
      expect(stop.estimatedCost).toBe(bms.estimatedCost);
      // From 125 km at 80%, 125 km remain = 50%, so 30% at the destination.
      expect(result.finalArrivalSocPercent).toBe(30);
    });

    it('never selects a station beyond the reachability point, whatever its ranking', async () => {
      // Breach at 200 km. At 180 km the arrival would be 12% (< 15%); 230 km is past the breach.
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('reachable-slow', 100, { maxPowerKw: 30 }),
        stationAtKm('below-reserve-fast', 180, { maxPowerKw: 150 }),
        stationAtKm('past-breach-fastest', 230, { maxPowerKw: 350 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.stationId)).toEqual(['reachable-slow']);
      expect(result.stops[0].arrivalSocPercent).toBe(40);
    });

    it('returns NO_COMPATIBLE_REACHABLE_STATION without selecting a rejected candidate', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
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
          missingTariffData: 0,
          missingConnectorData: 0,
        },
      });
      expect(CorridorFinder.toLegacyStops(result as AvailableCorridorChargingResult)).toEqual([]);
    });

    it('treats a departure below the reserve as unreachable rather than flooring SOC', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('near-start', 10)]);

      const result = await CorridorFinder.findChargingStops({ ...route(2, 12), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
    });

    it('never selects a station without a compatible connector', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('type2-only-fast', 125, { connectorTypes: ['TYPE2'], maxPowerKw: 350 }),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
      if (result.outcome === 'NO_COMPATIBLE_REACHABLE_STATION') {
        expect(result.rejected.incompatibleConnector).toBe(1);
      }
    });

    it('selects a compatible lower-power station over an incompatible faster one', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('type2-only-fast', 125, { connectorTypes: ['TYPE2'], maxPowerKw: 350 }),
        stationAtKm('ccs2-slow', 100, { connectorTypes: ['CCS2'], maxPowerKw: 50 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.stationId)).toEqual(['ccs2-slow']);
      expect(result.stops[0].connectorType).toBe('CCS2');
      expect(result.rejected.incompatibleConnector).toBe(1);
    });

    it('prioritizes higher power among reachable compatible stations', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('slow', 100, { maxPowerKw: 22 }),
        stationAtKm('fast', 100, { maxPowerKw: 120 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => s.stationId)).toEqual(['fast']);
      expect(result.stops[0].chargerPowerKw).toBe(120);
    });

    describe('ranking: the latest useful stop, power as a tie-breaker', () => {
      it('does not choose a trivial early top-up because its power is higher (review C1)', async () => {
        // 250 km from 80%: SOC 80 - 0.4 * d, breaching the 15% reserve at 162.5 km. The 150 kW stations
        // at 3/6/9 km arrive at 78.8/77.6/76.4% (a <= 3.6% top-up); the 60 kW station at 150 km arrives
        // at 20% and, charged to 80%, reaches the destination at 40%. Ranking by power picked km 9 and
        // then still needed the km 150 stop.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('fast-km3', 3, { maxPowerKw: 150 }),
          stationAtKm('fast-km6', 6, { maxPowerKw: 150 }),
          stationAtKm('fast-km9', 9, { maxPowerKw: 150 }),
          stationAtKm('slow-km150', 150, { maxPowerKw: 60 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([['slow-km150', 20]]);
        expect(result.finalArrivalSocPercent).toBe(40);
      });

      it('prefers the later stop even when an earlier, faster one would also complete the trip', async () => {
        // From 100 km (40% -> 80%) the destination is reached at 20%; from 150 km at 40%.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('fast-km100', 100, { maxPowerKw: 150 }),
          stationAtKm('slow-km150', 150, { maxPowerKw: 60 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => s.stationId)).toEqual(['slow-km150']);
      });

      it('never prefers a later station that arrives below the reserve or lies past the breach', async () => {
        // Breach at 162.5 km: km 165 arrives at 14% and km 200 lies past the breach, whatever their power.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('reachable', 120, { maxPowerKw: 22 }),
          stationAtKm('below-reserve', 165, { maxPowerKw: 350 }),
          stationAtKm('past-breach', 200, { maxPowerKw: 350 }),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([['reachable', 32]]);
        // From 120 km at 80%, 130 km remain = 52%.
        expect(result.finalArrivalSocPercent).toBe(28);
      });

      it('skips a later stop whose charge does not move the next reserve breach forward', async () => {
        // Steps (50 km, 1 kWh = 2%): 0.25, 0.75, two descents (net -3 = 1 - 4, net -5 = 2 - 7), then
        // 10, 10, 10, 9.7. Uncharged from 80%: 79.5 (Y, 50 km) / 78 (X, 100 km) / 84 / 94 / 74 / 54 / 34
        // / 14.6, breaching at ~399 km.
        // Charged at X (78 -> 80%): the first descent starts at 80% -> 86%; the second starts above 85%
        // and loses its credit -> 82% (uncharged: 94%), breaching earlier at ~368 km. No progress.
        // Charged at Y (79.5 -> 80%): 78.5 / 84.5 / 94.5 (both descents start at or below 85%) / 74.5 /
        // 54.5 / 34.5 / 15.1 at the destination. "Latest" alone (or power) would pick X and then fail.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('Y', 50, { maxPowerKw: 50 }),
          stationAtKm('X', 100, { maxPowerKw: 150 }),
        ]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([0.25, 0.75, -3, -5, 10, 10, 10, 9.7], 80, [0, 0, 4, 7, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([['Y', 79.5]]);
        expect(result.finalArrivalSocPercent).toBe(15.1);
      });
    });

    it('counts consumption right after a recharge when planning a second stop', async () => {
      // 8 steps (400 km). Leg 1 breaches at 200 km, so only s1 (150 km, arrival 20%) qualifies.
      // Leg 2 starts at 150 km with 80%: SOC(d) = 80 - 0.4 * (d - 150), breaching at 350 km.
      //   s2 at 300 km -> 20% (reachable); s2-fast at 330 km -> 8% (below the reserve).
      // Skipping the 150->200 km segment after charging would show s2-fast at 28% and pick it.
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('s1', 150),
        stationAtKm('s2', 300, { maxPowerKw: 60 }),
        stationAtKm('s2-fast', 330, { maxPowerKw: 150 }),
      ]);

      const result = planned(await CorridorFinder.findChargingStops({ ...route(8), vehicleCompatibility: CCS2_VEHICLE }));

      expect(result.stops.map((s) => [s.stationId, s.sequence, s.arrivalSocPercent])).toEqual([
        ['s1', 1, 20],
        ['s2', 2, 20],
      ]);
      // From 300 km at 80%, 100 km remain = 40%, so 40% at the destination.
      expect(result.finalArrivalSocPercent).toBe(40);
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
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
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

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([
          ['s1', 20],
          ['s3', 26],
        ]);
        // From s3 at 80%: 100 km remain = 40%.
        expect(result.finalArrivalSocPercent).toBe(40);
      });

      it('rejects the second station when the contained replay cannot reach it with the reserve', async () => {
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('s1', 150),
          stationAtKm('s2', 445, { maxPowerKw: 150 }),
        ]);

        const result = await CorridorFinder.findChargingStops({
          ...route(descentNet, 80, descentRegen),
          vehicleCompatibility: CCS2_VEHICLE,
        });

        expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
        if (result.outcome !== 'NO_COMPATIBLE_REACHABLE_STATION') return;
        expect(result.rejected.unreachableWithReserve).toBe(1);
      });

      it('removes the credit of a post-charge mild descent whose net stays positive, starting above 85%', async () => {
        // Step 4 is a steep descent (net -5 = 2 - 7); step 5 a mild one (net +2 kWh = 5 kWh driving -
        // 3 kWh regeneration). Leg 1 from 80%: 60/40/20/30/26/6, breach at 300 km: only s1 (150 km, 20%).
        // Leg 2 from s1 at 80%: step 4 starts at 80% -> 90%. Step 5 starts at 90% (> 85%): 5 kWh without
        // credit -> 80% (keeping the credit: 2 kWh -> 86%). Then 60/40/20 (400 km)/0: s2 arrives at 20%.
        // Keeping the credit, or zeroing only negative net energy, would give s2 26%.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('s1', 150), stationAtKm('s2', 400)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([10, 10, 10, -5, 2, 10, 10, 10, 10], 80, [0, 0, 0, 7, 3, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([
          ['s1', 20],
          ['s2', 20],
        ]);
        // From s2 at 80%: 50 km remain = 20% -> 60%.
        expect(result.finalArrivalSocPercent).toBe(60);
      });

      it('credits a post-charge step that starts at or below 85% in full, as the model does, capped at 100%', async () => {
        // Leg 1 from 80%: 60/40/20, descent (net -15 = 5 - 20) +30% -> 50, then 30/10: only s1 (150 km).
        // Leg 2 from s1 at 80%: the descent starts at 80% (<= 85%), so it keeps its full credit although
        // it would end at 110%; SOC is capped at 100%. Then 80/60/40/20 (400 km)/0: s2 arrives at 20%.
        // Removing the credit here would give 70% and leave s2 unreachable; no cap would give 30%.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('s1', 150), stationAtKm('s2', 400)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([10, 10, 10, -15, 10, 10, 10, 10, 10], 80, [0, 0, 0, 20, 0, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([
          ['s1', 20],
          ['s2', 20],
        ]);
        // From s2 at 80%: 50 km remain = 20% -> 60%.
        expect(result.finalArrivalSocPercent).toBe(60);
      });

      it('keeps the energy model regeneration before any charge, capped at 100%', async () => {
        // From 95% (> 85%), the first descent (net -5 = 2 - 7) is the model figure for this very SOC,
        // so it is used unchanged: +10% capped at 100% (not 105%). Then 80/60/40/20/0.
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('after-descent', 250)]);

        const result = planned(
          await CorridorFinder.findChargingStops({
            ...route([-5, 10, 10, 10, 10, 10], 95, [7, 0, 0, 0, 0, 0]),
            vehicleCompatibility: CCS2_VEHICLE,
          })
        );

        // Uncapped would be 25%; removing the credit before a charge would be 11% (unreachable).
        expect(result.stops.map((s) => [s.stationId, s.arrivalSocPercent])).toEqual([['after-descent', 20]]);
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
      it('counts a station without connector facts as missing connector data, not incompatible', async () => {
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('no-connectors', 100, { connectorTypes: [] })]);

        const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

        expect(result).toMatchObject({
          outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
          rejected: { incompatibleConnector: 0, missingConnectorData: 1, unreachableWithReserve: 0 },
        });
      });

      it('counts an unreachable station as unreachable even when its tariff is also unknown', async () => {
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('unreachable-no-tariff', 180, { tariffPerKwh: null }),
        ]);

        const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

        expect(result).toMatchObject({
          outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
          rejected: { unreachableWithReserve: 1, missingTariffData: 0, incompatibleConnector: 0 },
        });
      });

      it('recommends a complete station while counting a reachable unknown-tariff one as missing tariff', async () => {
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
          stationAtKm('no-tariff-fast', 125, { tariffPerKwh: null, maxPowerKw: 350 }),
          stationAtKm('complete', 100),
        ]);

        const result = planned(await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE }));

        expect(result.stops.map((s) => s.stationId)).toEqual(['complete']);
        expect(result.rejected).toMatchObject({ missingTariffData: 1, incompatibleConnector: 0 });
      });

      it('keeps candidates whose power, tariff and connectors are unknown when compatibility is unknown', async () => {
        vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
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
          tariffPerKwh: null,
        });
        expect(result.candidates[0].arrivalSocPercent).toBe(30);
        expect(result.rejected).toEqual({
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 0,
          missingTariffData: 0,
          missingConnectorData: 0,
        });
      });
    });

    it('recommends stops only with known compatibility', () => {
      expect(CorridorFinder.canRecommendStops(CCS2_VEHICLE)).toBe(true);
      expect(CorridorFinder.canRecommendStops(UNKNOWN_VEHICLE)).toBe(false);
    });

    it('keeps unknown connector compatibility explicit: candidates only, no assumed connector', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('candidate', 125, { connectorTypes: ['TYPE2', 'CCS2'] }),
        stationAtKm('past-breach', 230),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: UNKNOWN_VEHICLE });

      expect(result.outcome).toBe('COMPATIBILITY_UNKNOWN');
      if (result.outcome !== 'COMPATIBILITY_UNKNOWN') return;
      expect(result.candidates).toHaveLength(1);
      const candidate = result.candidates[0];
      expect(candidate.station.id).toBe('candidate');
      expect(candidate.arrivalSocPercent).toBe(30);
      expect(candidate).not.toHaveProperty('connectorType');
      expect(result.rejected.unreachableWithReserve).toBe(1);
      // A candidate is not a recommendation in the legacy response.
      expect(CorridorFinder.toLegacyStops(result)).toEqual([]);
    });

    it('never recommends stations whose power or tariff is UNKNOWN', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([
        stationAtKm('unknown-tariff', 100, { tariffPerKwh: null }),
        stationAtKm('unknown-power', 100, { maxPowerKw: null }),
      ]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result).toEqual({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        rejected: {
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 1,
          missingTariffData: 1,
          missingConnectorData: 0,
        },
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
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([farAway]);

      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      expect(result.outcome).toBe('NO_COMPATIBLE_REACHABLE_STATION');
    });

    it('distinguishes a successful empty station query from a failed one', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([]);
      const empty = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });
      // A successful query with no stations: the answer is "none reachable", with nothing rejected.
      expect(empty).toEqual({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        rejected: {
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 0,
          missingTariffData: 0,
          missingConnectorData: 0,
        },
      });

      vi.spyOn(stationRepository, 'findMany').mockRejectedValueOnce(new Error('db down'));
      const failed = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });
      expect(failed).toEqual({ outcome: 'UNAVAILABLE', reason: 'CHARGER_DATA_UNAVAILABLE' });
    });

    it('reports a failed PostGIS corridor query as UNAVAILABLE without falling back to all stations', async () => {
      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockRejectedValueOnce(new Error('postgis down'));
      const findMany = vi.spyOn(stationRepository, 'findMany');
      const findManyByIds = vi.spyOn(stationRepository, 'findManyByIds');

      const result = await CorridorFinder.findChargingStops({
        ...route(5),
        coordinates: [
          [73, LAT],
          [lonAtKm(250), LAT],
        ],
        vehicleCompatibility: CCS2_VEHICLE,
      });

      expect(result).toEqual({ outcome: 'UNAVAILABLE', reason: 'CHARGER_DATA_UNAVAILABLE' });
      expect(findMany).not.toHaveBeenCalled();
      expect(findManyByIds).not.toHaveBeenCalled();
    });

    it('uses the PostGIS corridor query when a polyline is available', async () => {
      const station = stationAtKm('corridor-hit', 100);
      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce([{ id: station.id }]);
      vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce([station]);

      const result = planned(
        await CorridorFinder.findChargingStops({
          ...route(5),
          coordinates: [
            [73, LAT],
            [lonAtKm(250), LAT],
          ],
          vehicleCompatibility: CCS2_VEHICLE,
        })
      );

      expect(result.stops.map((s) => s.stationId)).toEqual(['corridor-hit']);
    });

    it('legacy view keeps the legacy stop fields only', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([stationAtKm('legacy', 100)]);
      const result = await CorridorFinder.findChargingStops({ ...route(5), vehicleCompatibility: CCS2_VEHICLE });

      const [legacy] = CorridorFinder.toLegacyStops(result as AvailableCorridorChargingResult);
      expect(legacy.stationId).toBe('legacy');
      expect(legacy.arrivalSocPercent).toBe(40);
      expect(legacy).not.toHaveProperty('routeDistanceKm');
      expect(legacy).not.toHaveProperty('sequence');
    });
  });
});
