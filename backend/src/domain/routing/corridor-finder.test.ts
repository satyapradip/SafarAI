import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CorridorFinder } from './corridor-finder.js';
import { RouteWaypoint } from '@safarai/types';
import { prisma } from '../../db/prisma.js';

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
      const mockStation = {
        id: 'station-khandala-1',
        name: 'Tata Power Khandala Fast Hub',
        networkName: 'Tata Power EZ Charge',
        address: 'Mumbai-Pune Expressway, Khandala',
        latitude: 18.755,
        longitude: 73.380,
        connectorTypes: ['CCS2', 'TYPE2'],
        maxPowerKw: 60,
        tariffPerKwh: 21,
        totalSlots: 4,
        availableSlots: 2,
        status: 'ACTIVE',
      };

      vi.spyOn(prisma, '$queryRaw').mockResolvedValueOnce([mockStation as any]);
      vi.spyOn(prisma.chargingStation, 'findMany').mockResolvedValueOnce([mockStation as any]);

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
      const slowStation = {
        id: 'station-slow',
        name: 'Slow AC Station',
        networkName: 'Local AC',
        address: 'Highway Side',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['TYPE2'],
        maxPowerKw: 22,
        tariffPerKwh: 15,
        status: 'ACTIVE',
      };

      const fastStation = {
        id: 'station-fast',
        name: 'Jio-bp Pulse Supercharger',
        networkName: 'Jio-bp Pulse',
        address: 'Expressway Food Plaza',
        latitude: 18.790,
        longitude: 73.310,
        connectorTypes: ['CCS2', 'TYPE2'],
        maxPowerKw: 120,
        tariffPerKwh: 24,
        status: 'ACTIVE',
      };

      vi.spyOn(prisma.chargingStation, 'findMany').mockResolvedValueOnce([
        slowStation as any,
        fastStation as any,
      ]);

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
  });
});
