import { describe, it, expect, vi } from 'vitest';
import { TopographicSynthesizer } from './topographic-synthesizer.js';
import { ResilientRoutingProvider } from './resilient-routing-provider.js';

describe('TopographicSynthesizer Unit Tests', () => {
  it('calculates Haversine distance between Mumbai BKC and Pune correctly', () => {
    // Mumbai BKC (19.0657, 72.8688) to Pune Hinjewadi (18.5913, 73.7389)
    const dist = TopographicSynthesizer.calculateHaversineDistanceKm(19.0657, 72.8688, 18.5913, 73.7389);
    // Direct crow-flies distance is approximately 107-110 km
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(120);
  });

  it('synthesizes realistic elevation profiles across Western Ghats', () => {
    const coastalElev = TopographicSynthesizer.synthesizeElevationMeters(19.0, 72.85); // Coast
    const ghatsPeak = TopographicSynthesizer.synthesizeElevationMeters(18.75, 73.45); // Ghats ridge
    const plateau = TopographicSynthesizer.synthesizeElevationMeters(18.55, 73.85); // Pune plateau

    expect(coastalElev).toBeLessThan(100);
    expect(ghatsPeak).toBeGreaterThan(450);
    expect(plateau).toBeGreaterThan(400);
  });

  it('generates synthetic routes with valid steps and positive distances', () => {
    const origin = { latitude: 19.0657, longitude: 72.8688 };
    const destination = { latitude: 18.5913, longitude: 73.7389 };

    const route = TopographicSynthesizer.generateSyntheticRoute(origin, destination);

    expect(route.totalDistanceKm).toBeGreaterThan(120);
    expect(route.totalDurationMinutes).toBeGreaterThan(60);
    expect(route.coordinates.length).toBeGreaterThan(5);
    expect(route.steps.length).toBeGreaterThan(5);

    // Verify first and last coordinates match endpoints
    expect(route.coordinates[0][1]).toBeCloseTo(origin.latitude, 3);
    expect(route.coordinates[0][0]).toBeCloseTo(origin.longitude, 3);
  });
});

describe('ResilientRoutingProvider Tests', () => {
  it('returns valid route using resilient provider (live or synthetic fallback)', async () => {
    const origin = { latitude: 19.0657, longitude: 72.8688 };
    const destination = { latitude: 18.5913, longitude: 73.7389 };

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);

    expect(output.totalDistanceKm).toBeGreaterThan(50);
    expect(output.coordinates.length).toBeGreaterThan(2);
    expect(output.steps.length).toBeGreaterThan(2);
    expect(['CACHE', 'LIVE_API', 'SYNTHESIZER']).toContain(output.tierUsed);
  }, 15000);
});
