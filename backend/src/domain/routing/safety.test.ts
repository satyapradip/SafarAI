import { describe, it, expect } from 'vitest';
import { SafetyService } from '../../services/safety.service.js';
import { SAFE_HAVENS_SEED, SCAM_ALERTS_SEED } from '../../db/seed-safety.js';

describe('SafetyService: Women Safety & Local Scam Radar (Sub-Phase 3C)', () => {
  const service = new SafetyService(SAFE_HAVENS_SEED, SCAM_ALERTS_SEED);

  // Mumbai (19.0760, 72.8777) to Pune (18.5204, 73.8567)
  const mumbaiPuneQuery = {
    originLat: 19.0760,
    originLng: 72.8777,
    destLat: 18.5204,
    destLng: 73.8567,
    maxDetourKm: 25,
  };

  it('should compute an empirical corridor safety report for Mumbai - Pune route with high rating', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    expect(report.overallSafetyScore).toBeGreaterThanOrEqual(85);
    expect(report.safetyLevel).toBe('EXCELLENT');
    expect(report.nightTravelSafe).toBe(true);
    expect(report.factors.lightingScore).toBeGreaterThanOrEqual(8.0);
    expect(report.factors.highwayPatrolScore).toBeGreaterThanOrEqual(8.5);
  });

  it('should find verified safe-havens along the corridor and sort them sequentially', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    expect(report.safeHavens.length).toBeGreaterThanOrEqual(3);
    const havenNames = report.safeHavens.map((h) => h.name);
    expect(havenNames).toContain('Khalapur Toll Plaza & Highway Security Post');
    expect(havenNames).toContain('Khandala Traffic Police Assistance Post');

    // Sequential verification: Distance from Mumbai must be non-decreasing
    let prevDist = -1;
    report.safeHavens.forEach((haven) => {
      const dist = service.haversineDistanceKm(
        mumbaiPuneQuery.originLat,
        mumbaiPuneQuery.originLng,
        haven.location.latitude,
        haven.location.longitude
      );
      expect(dist).toBeGreaterThanOrEqual(prevDist);
      prevDist = dist;
    });
  });

  it('should match contextual scam alerts documented for the corridor', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    expect(report.scamAlerts.length).toBeGreaterThanOrEqual(1);
    const scamTitles = report.scamAlerts.map((s) => s.title);
    expect(scamTitles).toContain('Ghat Puncture Extortion & Fake Tire Deflation Alert');

    const punctureAlert = report.scamAlerts.find((s) => s.category === 'PUNCTURE_EXTORTION');
    expect(punctureAlert).toBeDefined();
    expect(punctureAlert?.howToAvoid).toContain('Never pull over for gesturing motorists');
    expect(punctureAlert?.verifiedReportsCount).toBeGreaterThan(0);
  });

  it('should return national emergency helplines including Women Helpline 1091', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    const numbers = report.emergencyHelplines.map((h) => h.number);
    expect(numbers).toContain('112'); // Police/Unified
    expect(numbers).toContain('1091'); // Women Safety
    expect(numbers).toContain('1033'); // NHAI Highway
  });

  it('should flag caution for remote or unmonitored routes with zero safe-havens', () => {
    // Remote route in Andaman/Nicobar
    const remoteQuery = {
      originLat: 11.6234,
      originLng: 92.7265,
      destLat: 9.1550,
      destLng: 92.7560,
      maxDetourKm: 15,
    };

    const report = service.getCorridorSafetyReport(remoteQuery);

    expect(report.safeHavens).toEqual([]);
    expect(report.scamAlerts).toEqual([]);
    expect(report.overallSafetyScore).toBeLessThan(70);
    expect(report.nightTravelSafe).toBe(false);
    expect(report.nightTravelAdvisory).toContain('Exercise caution');
  });
});
