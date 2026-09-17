import { config } from '../../config/index.js';
import { logger } from '../../middleware/error.middleware.js';
import { OsrmRouteResult, OsrmStep } from './osrm-client.js';

/**
 * Decodes a standard Google / Ola encoded polyline string into [longitude, latitude] coordinates.
 */
export function decodePolyline(encoded: string): [number, number][] {
  const coordinates: [number, number][] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    // Convert from micro-degrees to degrees; output in [lon, lat] format
    coordinates.push([
      Math.round((lng * 1e-5) * 100000) / 100000,
      Math.round((lat * 1e-5) * 100000) / 100000,
    ]);
  }
  return coordinates;
}

export class OlaMapsClient {
  private static readonly TIMEOUT_MS = 5000;

  /**
   * Fetches driving route geometry and turn-by-turn steps from Ola Maps Routing API.
   * Returns null if OLA_MAPS_API_KEY is not configured or if the request times out/fails,
   * allowing the resilient provider to seamlessly fall back to OSRM.
   */
  public static async fetchRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): Promise<OsrmRouteResult | null> {
    if (!config.OLA_MAPS_API_KEY || config.OLA_MAPS_API_KEY.trim() === '') {
      return null;
    }

    const url = `${config.OLA_MAPS_BASE_URL}/directions?origin=${origin.latitude},${origin.longitude}&destination=${destination.latitude},${destination.longitude}&mode=driving&alternatives=false&steps=true&api_key=${encodeURIComponent(config.OLA_MAPS_API_KEY)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'SafarAI-OlaMaps-Provider/1.0',
          'X-Request-Id': crypto.randomUUID(),
        },
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        logger.warn({ status: response.status, error: errText }, 'Ola Maps API responded with non-200 status');
        return null;
      }

      interface OlaMapsResponse {
        status?: string;
        routes?: Array<{
          overview_polyline?: string | { points?: string };
          geometry?: { coordinates?: [number, number][]; points?: string };
          legs?: Array<{
            distance?: { value?: number } | number;
            duration?: { value?: number } | number;
            steps?: Array<{
              distance?: { value?: number } | number;
              duration?: { value?: number } | number;
              start_location?: { lat: number; lng?: number; lon?: number };
              end_location?: { lat: number; lng?: number; lon?: number };
              instruction?: string;
              instructions?: string;
              maneuver?: string | { type?: string };
              html_instructions?: string;
              polyline?: { points?: string } | string;
            }>;
          }>;
        }>;
      }

      const data = (await response.json()) as OlaMapsResponse;

      if (!data.routes || data.routes.length === 0) {
        logger.warn({ status: data.status }, 'Ola Maps returned zero routes');
        return null;
      }

      const primaryRoute = data.routes[0];
      const leg = primaryRoute.legs?.[0];

      const distanceMeters =
        typeof leg?.distance === 'object'
          ? leg.distance.value || 0
          : typeof leg?.distance === 'number'
          ? leg.distance
          : 0;

      const durationSeconds =
        typeof leg?.duration === 'object'
          ? leg.duration.value || 0
          : typeof leg?.duration === 'number'
          ? leg.duration
          : 0;

      // Extract geometry coordinates: either GeoJSON coordinates or decoded polyline
      let coordinates: [number, number][] = [];

      if (primaryRoute.geometry?.coordinates && primaryRoute.geometry.coordinates.length > 0) {
        coordinates = primaryRoute.geometry.coordinates;
      } else {
        const polylineStr =
          typeof primaryRoute.overview_polyline === 'string'
            ? primaryRoute.overview_polyline
            : primaryRoute.overview_polyline?.points ||
              primaryRoute.geometry?.points;

        if (polylineStr) {
          coordinates = decodePolyline(polylineStr);
        }
      }

      if (coordinates.length === 0) {
        // Fallback: build straight step line
        coordinates = [
          [origin.longitude, origin.latitude],
          [destination.longitude, destination.latitude],
        ];
      }

      // Convert Ola Maps steps to standardized OsrmStep format
      const steps: OsrmStep[] = (leg?.steps || []).map((st) => {
        const stepDist = typeof st.distance === 'object' ? st.distance.value || 0 : Number(st.distance) || 0;
        const stepDur = typeof st.duration === 'object' ? st.duration.value || 0 : Number(st.duration) || 0;

        const polylinePoints =
          typeof st.polyline === 'string'
            ? st.polyline
            : st.polyline?.points;

        const stepCoords: [number, number][] = polylinePoints
          ? decodePolyline(polylinePoints)
          : [
              [st.start_location?.lng ?? st.start_location?.lon ?? origin.longitude, st.start_location?.lat ?? origin.latitude],
              [st.end_location?.lng ?? st.end_location?.lon ?? destination.longitude, st.end_location?.lat ?? destination.latitude],
            ];

        // Extract human-readable navigation instructions from Ola Maps
        const rawInstruction =
          st.instructions ||
          st.instruction ||
          st.html_instructions?.replace(/<[^>]*>?/gm, '');

        const instructionText = rawInstruction && rawInstruction.trim() !== ''
          ? rawInstruction.trim()
          : 'Highway Segment';

        const rawManeuver =
          typeof st.maneuver === 'string'
            ? st.maneuver
            : (st.maneuver as any)?.type || 'turn';

        return {
          distance: stepDist,
          duration: stepDur,
          name: instructionText,
          geometry: {
            coordinates: stepCoords,
          },
          maneuver: {
            type: rawManeuver,
            location: stepCoords[0] || [origin.longitude, origin.latitude],
            instruction: instructionText,
          },
        };
      });

      return {
        distanceMeters,
        durationSeconds,
        coordinates,
        steps,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn({ err: msg }, 'Ola Maps routing request failed or timed out; falling back');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
