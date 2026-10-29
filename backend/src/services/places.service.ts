import {
  CorridorPlaceDto,
  CorridorPlaceDtoSchema,
  HighwayPlaceDto,
  CorridorPlacesQuery,
} from '@safarai/types';
import { HIGHWAY_PLACES_SEED } from '../db/seed-places.js';

/**
 * The runtime place for a seed record (DEC-053). The seed's charger fields (`hasEvCharger`,
 * `evChargerDetails`, the `EV_CHARGING` amenity) are unverified claims, not evidence of a usable
 * charger, so none is served: the DTO is built field by field (a seed field is never passed through
 * by spreading) and checked against the strict runtime schema. A record that claims a charger has its
 * description withheld (null, UNKNOWN), because the text repeats the claim; it is not rewritten.
 */
export function toCorridorPlace(source: HighwayPlaceDto): CorridorPlaceDto {
  const claimsCharger = source.hasEvCharger === true || source.amenities.includes('EV_CHARGING');
  return CorridorPlaceDtoSchema.parse({
    id: source.id,
    name: source.name,
    category: source.category,
    highway: source.highway,
    corridor: source.corridor,
    location: {
      latitude: source.location.latitude,
      longitude: source.location.longitude,
      address: source.location.address,
    },
    rating: source.rating,
    reviewCount: source.reviewCount,
    cleanlinessScore: source.cleanlinessScore,
    dietary: source.dietary,
    amenities: source.amenities.filter((amenity) => amenity !== 'EV_CHARGING'),
    photoUrl: source.photoUrl,
    specialtyDishes: source.specialtyDishes,
    priceRange: source.priceRange,
    avgDetourMinutes: source.avgDetourMinutes,
    detourDistanceKm: source.detourDistanceKm,
    description: claimsCharger ? null : source.description,
    // R1-G4: a seed record is demo data, never verified real-world information.
    dataOrigin: 'DEMO_SEED',
  });
}

export class PlacesService {
  /** Runtime places only: the seed records are converted once, so no filter can see a charger claim. */
  private places: CorridorPlaceDto[];

  constructor(customSeed?: HighwayPlaceDto[]) {
    this.places = (customSeed || HIGHWAY_PLACES_SEED).map(toCorridorPlace);
  }

  /**
   * Find places situated along the travel corridor between origin and destination.
   * Matches places within maxDetourKm buffer from the route vector and applies dietary,
   * rating, amenity, and category filters.
   */
  public findCorridorPlaces(query: CorridorPlacesQuery): CorridorPlaceDto[] {
    const {
      originLat,
      originLng,
      destLat,
      destLng,
      category,
      dietary,
      minRating = 3.8,
      cleanWashroomOnly,
      maxDetourKm = 15,
    } = query;

    // Filter candidate places
    const matched = this.places.filter((place) => {
      // 1. Category Filter
      if (category && place.category !== category) {
        return false;
      }

      // 2. Rating Threshold
      if (place.rating < minRating) {
        return false;
      }

      // 3. Strict Dietary Guarantee
      if (dietary && dietary !== 'ALL') {
        if (dietary === 'PURE_VEG') {
          if (place.dietary !== 'PURE_VEG' && place.dietary !== 'JAIN_FRIENDLY') {
            return false;
          }
        } else if (dietary === 'JAIN_FRIENDLY') {
          if (place.dietary !== 'JAIN_FRIENDLY' && place.dietary !== 'PURE_VEG') {
            return false;
          }
        } else if (place.dietary !== dietary) {
          return false;
        }
      }

      // 4. Clean Washroom Guarantee
      if (cleanWashroomOnly) {
        const hasCleanWashroom = place.amenities.includes('CLEAN_WASHROOM');
        if (!hasCleanWashroom || place.cleanlinessScore < 4.0) {
          return false;
        }
      }

      // 5. Proximity to corridor segment
      const detourDist = this.computeDistanceToSegmentKm(
        place.location.latitude,
        place.location.longitude,
        originLat,
        originLng,
        destLat,
        destLng
      );

      // Check detour threshold
      if (detourDist > maxDetourKm) {
        return false;
      }

      return true;
    });

    // Sort matching places sequentially from origin toward destination
    const sorted = [...matched].sort((a, b) => {
      const distA = this.haversineDistanceKm(
        originLat,
        originLng,
        a.location.latitude,
        a.location.longitude
      );
      const distB = this.haversineDistanceKm(
        originLat,
        originLng,
        b.location.latitude,
        b.location.longitude
      );
      return distA - distB;
    });

    return sorted;
  }

  /**
   * Great-circle distance between two coordinates in kilometers.
   */
  public haversineDistanceKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth radius in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) *
        Math.cos(this.deg2rad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Compute shortest distance from a point (P) to a line segment (A -> B) in km.
   */
  private computeDistanceToSegmentKm(
    pLat: number,
    pLng: number,
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number
  ): number {
    // Check if segment has near-zero length
    const segLengthKm = this.haversineDistanceKm(aLat, aLng, bLat, bLng);
    if (segLengthKm < 0.1) {
      return this.haversineDistanceKm(pLat, pLng, aLat, aLng);
    }

    // Vector projection parameter t on flat equirectangular projection
    const x = this.deg2rad(pLng - aLng) * Math.cos(this.deg2rad((aLat + pLat) / 2));
    const y = this.deg2rad(pLat - aLat);
    const dx = this.deg2rad(bLng - aLng) * Math.cos(this.deg2rad((aLat + bLat) / 2));
    const dy = this.deg2rad(bLat - aLat);

    const dot = x * dx + y * dy;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? dot / lenSq : 0;

    // Clamp t to segment bounds [0, 1]
    t = Math.max(0, Math.min(1, t));

    // Nearest point on segment
    const nearestLat = aLat + t * (bLat - aLat);
    const nearestLng = aLng + t * (bLng - aLng);

    return this.haversineDistanceKm(pLat, pLng, nearestLat, nearestLng);
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}

export const placesService = new PlacesService();
