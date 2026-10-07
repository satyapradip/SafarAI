import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CorridorFinder } from './corridor-finder.js';
import { RouteWaypoint } from '@safarai/types';
import { stationRepository, type StationRow } from '../../repositories/index.js';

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
    const mockWaypoints: RouteWaypoint[] = [
      {
        latitude: 19.076,
        longitude: 72.877,
        elevationMeters: 10,
        distanceFromStartKm: 0,
        estimatedSocPercent: 80,
        speedKmh: 60,
      },
      {
        latitude: 19.000,
        longitude: 73.100,
        elevationMeters: 50,
        distanceFromStartKm: 40,
        estimatedSocPercent: 65,
        speedKmh: 80,
      },
      {
        latitude: 18.800,
        longitude: 73.300,
        elevationMeters: 300,
        distanceFromStartKm: 80,
        estimatedSocPercent: 30,
        speedKmh: 75,
      },
      {
        latitude: 18.600,
        longitude: 73.600,
        elevationMeters: 550,
        distanceFromStartKm: 120,
        estimatedSocPercent: 12, // Dips below 15% safety margin!
        speedKmh: 65,
      },
      {
        latitude: 18.520,
        longitude: 73.856,
        elevationMeters: 560,
        distanceFromStartKm: 150,
        estimatedSocPercent: 2,
        speedKmh: 60,
      },
    ];

    it('should return empty array if waypoints is empty', async () => {
      const stops = await CorridorFinder.findChargingStops({
        waypoints: [],
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: true,
      });

      expect(stops).toEqual([]);
    });

    it('should return empty array when no charging is required and SOC stays above safety margin', async () => {
      const safeWaypoints: RouteWaypoint[] = [
        {
          latitude: 19.076,
          longitude: 72.877,
          elevationMeters: 10,
          distanceFromStartKm: 0,
          estimatedSocPercent: 90,
          speedKmh: 50,
        },
        {
          latitude: 19.050,
          longitude: 72.900,
          elevationMeters: 15,
          distanceFromStartKm: 15,
          estimatedSocPercent: 82,
          speedKmh: 50,
        },
      ];

      const stops = await CorridorFinder.findChargingStops({
        waypoints: safeWaypoints,
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: false,
      });

      expect(stops).toEqual([]);
    });

    it('should insert candidate charging stop before battery depletes below safety margin', async () => {
      // Mock DB charging station near Khandala / Lonavala
      const mockStation = stationRowFixture({
        id: 'station-khandala-1',
        name: 'Tata Power Khandala Fast Hub',
        networkName: 'Tata Power EZ Charge',
        latitude: 18.755,
        longitude: 73.380,
        connectorTypes: ['CCS2', 'TYPE2'],
        maxPowerKw: 60,
        tariffPerKwh: 21,
      });

      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce([{ id: mockStation.id }]);
      vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce([mockStation]);

      const stops = await CorridorFinder.findChargingStops({
        waypoints: mockWaypoints,
        coordinates: [
          [72.877, 19.076],
          [73.100, 19.000],
          [73.300, 18.800],
          [73.600, 18.600],
          [73.856, 18.520],
        ],
        usableBatteryCapacityKwh: 50,
        safetyMarginPercent: 15,
        isChargingRequired: true,
        preferredConnector: 'CCS2',
      });

      expect(stops.length).toBeGreaterThanOrEqual(1);
      const stop = stops[0];
      expect(stop.stationId).toBe('station-khandala-1');
      expect(stop.stationName).toBe('Tata Power Khandala Fast Hub');
      expect(stop.connectorType).toBe('CCS2');
      expect(stop.chargerPowerKw).toBe(60);
      expect(stop.targetSocPercent).toBe(80);
      expect(stop.arrivalSocPercent).toBeGreaterThanOrEqual(5);
      expect(stop.estimatedChargeMinutes).toBeGreaterThan(15);
      expect(stop.estimatedCost).toBeGreaterThan(0);
    });

    it('should prioritize stations with preferred connector and higher power', async () => {
      const slowStation = stationRowFixture({
        id: 'station-slow',
        name: 'Slow AC Station',
        networkName: 'Local AC',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['TYPE2'],
        maxPowerKw: 22,
        tariffPerKwh: 15,
      });

      const fastStation = stationRowFixture({
        id: 'station-fast',
        name: 'Fast CCS2 Fixture Station',
        networkName: 'Fixture Net',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['CCS2', 'TYPE2'],
        maxPowerKw: 120,
        tariffPerKwh: 24,
      });

      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([slowStation, fastStation]);

      const stops = await CorridorFinder.findChargingStops({
        waypoints: mockWaypoints,
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: true,
        preferredConnector: 'CCS2',
      });

      expect(stops.length).toBeGreaterThanOrEqual(1);
      // Fast station with CCS2 should be prioritized
      expect(stops[0].stationId).toBe('station-fast');
      expect(stops[0].connectorType).toBe('CCS2');
      expect(stops[0].chargerPowerKw).toBe(120);
    });

    it('never recommends stations whose power or tariff is UNKNOWN', async () => {
      const unknownTariff = stationRowFixture({
        id: 'station-unknown-tariff',
        name: 'Unknown Tariff',
        networkName: 'Fixture Net',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['CCS2'],
        maxPowerKw: 60,
        tariffPerKwh: null,
      });
      const unknownPower = stationRowFixture({
        id: 'station-unknown-power',
        name: 'Unknown Power',
        networkName: 'Fixture Net',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['CCS2'],
        maxPowerKw: null,
        tariffPerKwh: 20,
      });
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([unknownTariff, unknownPower]);

      const stops = await CorridorFinder.findChargingStops({
        waypoints: mockWaypoints,
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: true,
      });

      expect(stops).toEqual([]);
    });

    it('does not synthesize stations when no real station exists on the corridor', async () => {
      vi.spyOn(stationRepository, 'findMany').mockResolvedValueOnce([]);

      const stops = await CorridorFinder.findChargingStops({
        waypoints: mockWaypoints,
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: true,
      });

      expect(stops).toEqual([]);
    });

    it('returns no stops when station data is unavailable (repository failure)', async () => {
      vi.spyOn(stationRepository, 'findMany').mockRejectedValueOnce(new Error('db down'));

      const stops = await CorridorFinder.findChargingStops({
        waypoints: mockWaypoints,
        usableBatteryCapacityKwh: 60,
        safetyMarginPercent: 15,
        isChargingRequired: true,
      });

      expect(stops).toEqual([]);
    });
  });
});
