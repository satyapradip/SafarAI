import { describe, it, expect } from 'vitest';
import { CorridorSafetyReportSchema } from '@safarai/types';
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

  // R1-G4 (D1): this test previously asserted a safety score >= 85, an EXCELLENT level, "safe for night
  // travel" and lighting/patrol scores, all computed from the number of seed records, not from any source.
  it('derives no safety score, level, night-travel verdict, factors or corridor name; it is labelled demo', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    expect(CorridorSafetyReportSchema.safeParse(report).success).toBe(true);
    expect(report.dataOrigin).toBe('DEMO_SEED');
    for (const key of ['overallSafetyScore', 'safetyLevel', 'nightTravelSafe', 'nightTravelAdvisory', 'factors', 'corridorName']) {
      expect(report).not.toHaveProperty(key);
    }
    expect(JSON.stringify(report)).not.toMatch(/Verified safe|nighttime driving|avgEmergencyResponseMinutes/);
  });

  it('should find demo seed safe-havens along the corridor and sort them sequentially', () => {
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
    // R1-G4: no verification count (no report store backs it); the advisory is labelled demo.
    expect(punctureAlert).not.toHaveProperty('verifiedReportsCount');
    expect(punctureAlert?.dataOrigin).toBe('DEMO_SEED');
  });

  it('returns only the nationwide emergency helplines (DEC-071: 112 and NHAI 1033)', () => {
    const report = service.getCorridorSafetyReport(mumbaiPuneQuery);

    const numbers = report.emergencyHelplines.map((h) => h.number);
    expect(numbers).toEqual(['112', '1033']);
    for (const unverified of ['108', '1091', '181']) {
      expect(numbers).not.toContain(unverified);
    }
    expect(report.emergencyHelplines[0]).toEqual({
      name: 'National Emergency Number',
      number: '112',
      description: 'Police, fire and ambulance',
      iconType: 'POLICE',
    });
    expect(report.emergencyHelplines[1]).toEqual({
      name: 'NHAI Highway Helpline',
      number: '1033',
      description: 'Assistance on NHAI tolled National Highways',
      iconType: 'HIGHWAY',
    });
  });

  it('a remote route with no seed records has empty lists and no verdict', () => {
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
    // R1-G4: no records is "no demo record", never a safety verdict either way.
    expect(report).not.toHaveProperty('overallSafetyScore');
    expect(report).not.toHaveProperty('nightTravelSafe');
  });
});
