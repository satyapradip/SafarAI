import {
  AssistantQueryRequest,
  AssistantQueryResponse,
} from '@safarai/types';
import { placesService } from './places.service.js';
import { safetyService } from './safety.service.js';
import { corridorSeedSourcesEnabled } from '../domain/corridor-sources.js';

import { answerTravelQuestion } from './travel-assistant.js';

/** Chat resolves private context independently of the optional demonstration HUD. */
export class CopilotService {
  public processQuery(request: AssistantQueryRequest, userId?: string): Promise<AssistantQueryResponse> {
    return answerTravelQuestion(request, userId);
  }

  public async getCorridorContext(
    location: { latitude: number; longitude: number },
    vehicleMode?: 'EV' | 'PETROL',
    currentSocPercent?: number
  ): Promise<CorridorContext> {
    return this.gatherCorridorContext({ location, vehicleMode, currentSocPercent });
  }

  // ================================================================
  // PRIVATE: Corridor Context Gathering
  // ================================================================

  private async gatherCorridorContext(params: {
    location?: { latitude: number; longitude: number };
    vehicleMode?: string;
    currentSocPercent?: number;
    tripId?: string;
    originName?: string;
    destinationName?: string;
    routePlanDetails?: string;
    speedKmh?: number;
  }): Promise<CorridorContext> {
    const {
      location,
      vehicleMode,
      currentSocPercent,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
    } = params;

    // Nearby curated records need a real position. Without one, nothing is looked up or assumed.
    let nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }> = [];
    let scamAlerts: string[] = [];
    let safeHavens: Array<{ name: string; phone?: string }> = [];

    // R1-G4 (D1): seed places and advisories are demo data, used only in explicit demo mode. Otherwise there
    // is no places or safety source, so nothing is looked up and the answers state that no records exist.
    if (location && corridorSeedSourcesEnabled()) {
      const { latitude, longitude } = location;

      // Nearby places (dhabas, restrooms, stays)
      try {
        const places = placesService.findCorridorPlaces({
          originLat: latitude - 0.15,
          originLng: longitude - 0.15,
          destLat: latitude + 0.15,
          destLng: longitude + 0.15,
          dietary: 'ALL',
          minRating: 3.5,
          maxDetourKm: 15,
        });
        nearbyPlaces = places
          .map((p) => ({
            name: p.name,
            type: p.category,
            distanceKm: p.detourDistanceKm,
            rating: p.rating,
          }))
          .slice(0, 6);
      } catch {
        // Silently continue with empty places
      }

      // Safety context
      try {
        const safety = safetyService.getCorridorSafetyReport({
          originLat: latitude - 0.1,
          originLng: longitude - 0.1,
          destLat: latitude + 0.1,
          destLng: longitude + 0.1,
          maxDetourKm: 20,
        });
        scamAlerts = safety.scamAlerts.map((a) => `${a.title}: ${a.howToAvoid}`);
        // R1-E: seeded phone numbers have no source, so they are never surfaced; names only.
        safeHavens = safety.safeHavens.map((h) => ({ name: h.name }));
      } catch {
        // Silently continue
      }
    }

    // Only supplied values; a missing value stays undefined (unavailable), never a default.
    return {
      latitude: location?.latitude,
      longitude: location?.longitude,
      vehicleMode,
      currentSocPercent,
      tripId,
      originName,
      destinationName,
      routePlanDetails,
      speedKmh,
      nearbyPlaces,
      scamAlerts,
      safeHavens,
    };
  }

  // ================================================================
}

export interface CorridorContext {
  /** Device position; undefined (unavailable) when the request supplied none. */
  latitude?: number;
  longitude?: number;
  vehicleMode?: string;
  currentSocPercent?: number;
  tripId?: string;
  originName?: string;
  destinationName?: string;
  routePlanDetails?: string;
  speedKmh?: number;
  nearbyPlaces: Array<{ name: string; type: string; distanceKm: number; rating?: number }>;
  scamAlerts: string[];
  safeHavens: Array<{ name: string; phone?: string }>;
}

export const copilotService = new CopilotService();
