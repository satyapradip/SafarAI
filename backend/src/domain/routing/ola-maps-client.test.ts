import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OlaMapsClient, decodePolyline } from './ola-maps-client.js';
import { config } from '../../config/index.js';

describe('OlaMapsClient & Polyline Decoder (Sub-Phase 3A.3.2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('decodePolyline', () => {
    it('should accurately decode standard encoded polyline strings into [lon, lat] coordinates', () => {
      // Standard Google / OSRM encoded polyline for points (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
      const encoded = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
      const coordinates = decodePolyline(encoded);

      expect(coordinates.length).toBe(3);
      expect(coordinates[0][0]).toBeCloseTo(-120.2, 1);
      expect(coordinates[0][1]).toBeCloseTo(38.5, 1);
      expect(coordinates[1][0]).toBeCloseTo(-120.95, 1);
      expect(coordinates[1][1]).toBeCloseTo(40.7, 1);
      expect(coordinates[2][0]).toBeCloseTo(-126.45, 1);
      expect(coordinates[2][1]).toBeCloseTo(43.25, 1);
    });

    it('should return empty array for empty polyline string', () => {
      expect(decodePolyline('')).toEqual([]);
    });
  });

  describe('OlaMapsClient.fetchRoute', () => {
    it('should immediately return null when OLA_MAPS_API_KEY is not configured', async () => {
      const origKey = config.OLA_MAPS_API_KEY;
      (config as any).OLA_MAPS_API_KEY = '';

      const res = await OlaMapsClient.fetchRoute(
        { latitude: 19.076, longitude: 72.877 },
        { latitude: 18.52, longitude: 73.856 }
      );

      expect(res).toBeNull();
      (config as any).OLA_MAPS_API_KEY = origKey;
    });

    it('should parse valid Ola Maps response and return standardized OsrmRouteResult', async () => {
      const origKey = config.OLA_MAPS_API_KEY;
      (config as any).OLA_MAPS_API_KEY = 'mock_ola_key_123';

      const mockResponse = {
        status: 'SUCCESS',
        routes: [
          {
            geometry: {
              coordinates: [
                [72.877, 19.076],
                [73.856, 18.52],
              ],
            },
            legs: [
              {
                distance: { value: 148500 },
                duration: { value: 10800 },
                steps: [
                  {
                    distance: { value: 50000 },
                    duration: { value: 3600 },
                    html_instructions: 'Head towards Expressway',
                    start_location: { lat: 19.076, lng: 72.877 },
                    end_location: { lat: 18.9, lng: 73.1 },
                  },
                ],
              },
            ],
          },
        ],
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify(mockResponse), { status: 200 })
      );

      const res = await OlaMapsClient.fetchRoute(
        { latitude: 19.076, longitude: 72.877 },
        { latitude: 18.52, longitude: 73.856 }
      );

      expect(res).not.toBeNull();
      expect(res?.distanceMeters).toBe(148500);
      expect(res?.durationSeconds).toBe(10800);
      expect(res?.coordinates.length).toBe(2);
      expect(res?.steps.length).toBe(1);
      expect(res?.steps[0].name).toBe('Head towards Expressway');

      (config as any).OLA_MAPS_API_KEY = origKey;
    });

    it('should return null gracefully when Ola Maps responds with HTTP error status', async () => {
      const origKey = config.OLA_MAPS_API_KEY;
      (config as any).OLA_MAPS_API_KEY = 'mock_ola_key_123';

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('Rate limit exceeded', { status: 429 })
      );

      const res = await OlaMapsClient.fetchRoute(
        { latitude: 19.076, longitude: 72.877 },
        { latitude: 18.52, longitude: 73.856 }
      );

      expect(res).toBeNull();
      (config as any).OLA_MAPS_API_KEY = origKey;
    });

    it('should parse encoded polyline points format from Ola Maps and decode coordinates', async () => {
      const origKey = config.OLA_MAPS_API_KEY;
      (config as any).OLA_MAPS_API_KEY = 'mock_ola_key_123';

      const mockResponse = {
        status: 'OK',
        routes: [
          {
            geometry: {
              points: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
            },
            legs: [
              {
                distance: { value: 25000 },
                duration: { value: 1800 },
                steps: [
                  {
                    distance: 5000,
                    duration: 400,
                    instruction: 'Follow Mumbai-Pune Expressway',
                    polyline: '_p~iF~ps|U',
                  },
                ],
              },
            ],
          },
        ],
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify(mockResponse), { status: 200 })
      );

      const res = await OlaMapsClient.fetchRoute(
        { latitude: 19.076, longitude: 72.877 },
        { latitude: 18.52, longitude: 73.856 }
      );

      expect(res).not.toBeNull();
      expect(res?.distanceMeters).toBe(25000);
      expect(res?.coordinates.length).toBe(3);
      expect(res?.steps[0].name).toBe('Follow Mumbai-Pune Expressway');

      (config as any).OLA_MAPS_API_KEY = origKey;
    });
  });
});

