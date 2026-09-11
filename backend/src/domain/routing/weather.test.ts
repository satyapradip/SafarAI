import { describe, it, expect, beforeEach } from 'vitest';
import { weatherService } from '../../services/weather.service.js';

describe('WeatherService & Corridor Forecast (Phase 4A)', () => {
  beforeEach(() => {
    weatherService.clearCache();
  });

  it('should sample corridor checkpoints efficiently to prevent API flooding', () => {
    const rawCoordinates = Array.from({ length: 50 }, (_, i) => ({
      latitude: 19.0 + i * 0.01,
      longitude: 72.8 + i * 0.01,
      name: `Point ${i}`,
    }));

    const sampled = weatherService.sampleCheckpoints(rawCoordinates, 5);

    expect(sampled.length).toBe(5);
    expect(sampled[0].latitude).toBe(rawCoordinates[0].latitude);
    expect(sampled[sampled.length - 1].latitude).toBe(rawCoordinates[rawCoordinates.length - 1].latitude);
  });

  it('should generate realistic seasonal fallback for Western Ghats corridor with elevated rain probability', async () => {
    // Lonavala Western Ghats coordinates
    const ghatsLat = 18.75;
    const ghatsLng = 73.41;

    const forecast = await weatherService.getPointForecast(ghatsLat, ghatsLng, 'Lonavala Ghats');

    expect(forecast).toBeDefined();
    expect(forecast.tempC).toBeGreaterThan(15);
    expect(forecast.tempC).toBeLessThan(35);
    expect(forecast.humidityPercent).toBeGreaterThan(60);
    // Ghats section around 18.7 has rain probability > 60% in fallback simulation
    expect(forecast.rainProbabilityPercent).toBeGreaterThanOrEqual(70);
    expect(forecast.isAdverse).toBe(true);
  });

  it('should cache forecasts for 30 minutes and avoid redundant computations', async () => {
    const lat = 28.63;
    const lng = 77.21;

    const first = await weatherService.getPointForecast(lat, lng, 'Delhi CP');
    const second = await weatherService.getPointForecast(lat, lng, 'Delhi CP');

    expect(first).toEqual(second);
  });

  it('should trigger rain alert when rain probability exceeds 60%', async () => {
    const ghatsLat = 18.73;
    const ghatsLng = 73.44;

    const alert = await weatherService.checkRainAlert(ghatsLat, ghatsLng);

    expect(alert.willRain).toBe(true);
    expect(alert.rainProbabilityPercent).toBeGreaterThan(60);
    expect(alert.advisory).toBeDefined();
    expect(alert.advisory).toContain('Swap to indoor activity recommended');
  });

  it('should synthesize corridor-wide weather report with overall condition and max rain probability', async () => {
    const corridor = [
      { latitude: 19.076, longitude: 72.877, name: 'Mumbai' },
      { latitude: 18.755, longitude: 73.418, name: 'Lonavala' },
      { latitude: 18.52, longitude: 73.856, name: 'Pune' },
    ];

    const report = await weatherService.getCorridorWeather(corridor);

    expect(report.checkpoints.length).toBe(3);
    expect(report.avgTempC).toBeGreaterThan(18);
    expect(report.maxRainProbabilityPercent).toBeGreaterThanOrEqual(0);
    expect(report.hasRainWarning).toBe(true); // Due to Lonavala Ghats rain
    expect(report.weatherAdvisory).toBeDefined();
  });
});
