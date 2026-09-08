import { describe, it, expect } from 'vitest';
import { PlacesService } from '../../services/places.service.js';
import { HIGHWAY_PLACES_SEED } from '../../db/seed-places.js';

describe('PlacesService: Tourism, Food & Stays Discovery (Sub-Phase 3B)', () => {
  const service = new PlacesService(HIGHWAY_PLACES_SEED);

  // Mumbai (19.0760, 72.8777) to Pune (18.5204, 73.8567)
  const mumbaiPuneQuery = {
    originLat: 19.0760,
    originLng: 72.8777,
    destLat: 18.5204,
    destLng: 73.8567,
    maxDetourKm: 25,
  };

  it('should find highway places situated along the Mumbai - Pune corridor', () => {
    const places = service.findCorridorPlaces(mumbaiPuneQuery);
    expect(places.length).toBeGreaterThanOrEqual(4);

    const names = places.map((p) => p.name);
    expect(names).toContain('Kinara Village Dhaba');
    expect(names).toContain('Sunny Da Dhaba');
    expect(names).toContain('Rama Krishna Pure Veg Family Restaurant');
  });

  it('should strictly filter for PURE_VEG options and exclude non-veg dhabas', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      dietary: 'PURE_VEG',
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(['PURE_VEG', 'JAIN_FRIENDLY']).toContain(place.dietary);
    });

    const names = places.map((p) => p.name);
    expect(names).toContain('Rama Krishna Pure Veg Family Restaurant');
    expect(names).not.toContain('Kinara Village Dhaba');
    expect(names).not.toContain('Sunny Da Dhaba');
  });

  it('should filter strictly by category (VIEWPOINT)', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      category: 'VIEWPOINT',
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.category).toBe('VIEWPOINT');
    });

    const names = places.map((p) => p.name);
    expect(names).toContain('Tiger’s Leap & Sunset Valley Lookout');
  });

  it('should filter places by minimum rating threshold', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      minRating: 4.7,
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.rating).toBeGreaterThanOrEqual(4.7);
    });
  });

  it('should filter places with guaranteed clean washrooms', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      cleanWashroomOnly: true,
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.amenities).toContain('CLEAN_WASHROOM');
      expect(place.cleanlinessScore).toBeGreaterThanOrEqual(4.0);
    });
  });

  it('should order places sequentially along the travel direction from origin to destination', () => {
    const places = service.findCorridorPlaces(mumbaiPuneQuery);
    expect(places.length).toBeGreaterThanOrEqual(2);

    let prevDist = -1;
    places.forEach((place) => {
      const dist = service.haversineDistanceKm(
        mumbaiPuneQuery.originLat,
        mumbaiPuneQuery.originLng,
        place.location.latitude,
        place.location.longitude
      );
      expect(dist).toBeGreaterThanOrEqual(prevDist);
      prevDist = dist;
    });
  });

  it('should return an empty list gracefully for routes far away with zero matches', () => {
    // Port Blair to Nicobar coordinates
    const remoteQuery = {
      originLat: 11.6234,
      originLng: 92.7265,
      destLat: 9.1550,
      destLng: 92.7560,
      maxDetourKm: 15,
    };

    const places = service.findCorridorPlaces(remoteQuery);
    expect(places).toEqual([]);
  });
});
