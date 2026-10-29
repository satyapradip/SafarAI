import {
  CorridorSafeHavenDto,
  CorridorSafetyQuery,
  CorridorSafetyReportDto,
  CorridorScamAlertDto,
  SafeHavenStopDto,
  ScamAlertDto,
} from '@safarai/types';
import {
  SAFE_HAVENS_SEED,
  SCAM_ALERTS_SEED,
  NATIONAL_EMERGENCY_HELPLINES,
} from '../db/seed-safety.js';

/** A seed safe haven as served: identity and position only, labelled demo (R1-G4). Field by field. */
export function toCorridorSafeHaven(h: SafeHavenStopDto): CorridorSafeHavenDto {
  return {
    id: h.id,
    name: h.name,
    type: h.type,
    highway: h.highway,
    location: { latitude: h.location.latitude, longitude: h.location.longitude, address: h.location.address },
    detourDistanceKm: h.detourDistanceKm,
    dataOrigin: 'DEMO_SEED',
  };
}

/** A seed scam advisory as served: no verification count, labelled demo (R1-G4). Field by field. */
export function toCorridorScamAlert(a: ScamAlertDto): CorridorScamAlertDto {
  return {
    id: a.id,
    title: a.title,
    category: a.category,
    severity: a.severity,
    locationDescription: a.locationDescription,
    highway: a.highway,
    approxCoordinates: { latitude: a.approxCoordinates.latitude, longitude: a.approxCoordinates.longitude },
    tacticDescription: a.tacticDescription,
    howToAvoid: a.howToAvoid,
    dataOrigin: 'DEMO_SEED',
  };
}

export class SafetyService {
  private safeHavens: SafeHavenStopDto[];
  private scamAlerts: ScamAlertDto[];

  constructor(customHavens?: SafeHavenStopDto[], customScams?: ScamAlertDto[]) {
    this.safeHavens = customHavens || SAFE_HAVENS_SEED;
    this.scamAlerts = customScams || SCAM_ALERTS_SEED;
  }

  /**
   * The demo seed safe havens and scam advisories within a buffer of the corridor (R1-G4). Seed data only:
   * no record is verified or live, and no safety score or verdict is derived from them.
   */
  public getCorridorSafetyReport(query: CorridorSafetyQuery): CorridorSafetyReportDto {
    const { originLat, originLng, destLat, destLng, maxDetourKm = 20 } = query;

    // 1. Filter safe-havens situated along the travel corridor
    const matchedHavens = this.safeHavens.filter((haven) => {
      const dist = this.computeDistanceToSegmentKm(
        haven.location.latitude,
        haven.location.longitude,
        originLat,
        originLng,
        destLat,
        destLng
      );
      return dist <= maxDetourKm;
    });

    // 2. Filter scam alerts situated along the travel corridor
    const matchedScams = this.scamAlerts.filter((scam) => {
      const dist = this.computeDistanceToSegmentKm(
        scam.approxCoordinates.latitude,
        scam.approxCoordinates.longitude,
        originLat,
        originLng,
        destLat,
        destLng
      );
      return dist <= maxDetourKm;
    });

    // Sort safe-havens sequentially along the route
    const sortedHavens = [...matchedHavens].sort((a, b) => {
      const distA = this.haversineDistanceKm(originLat, originLng, a.location.latitude, a.location.longitude);
      const distB = this.haversineDistanceKm(originLat, originLng, b.location.latitude, b.location.longitude);
      return distA - distB;
    });

    // R1-G4 (D1): no safety score, level, night-travel verdict or "factors" (previously computed from the
    // number of seed records, e.g. "Verified safe for solo and nighttime driving") and no corridor name
    // (previously guessed from coordinate boxes). Every record is labelled demo seed data, and the
    // unsourced phone numbers, opening hours, CCTV, women-desk, feature and verification claims are dropped.
    return {
      dataOrigin: 'DEMO_SEED',
      safeHavens: sortedHavens.map(toCorridorSafeHaven),
      scamAlerts: matchedScams.map(toCorridorScamAlert),
      emergencyHelplines: NATIONAL_EMERGENCY_HELPLINES,
    };
  }

  public haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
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

  private computeDistanceToSegmentKm(
    pLat: number,
    pLng: number,
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number
  ): number {
    const segLengthKm = this.haversineDistanceKm(aLat, aLng, bLat, bLng);
    if (segLengthKm < 0.1) {
      return this.haversineDistanceKm(pLat, pLng, aLat, aLng);
    }

    const x = this.deg2rad(pLng - aLng) * Math.cos(this.deg2rad((aLat + pLat) / 2));
    const y = this.deg2rad(pLat - aLat);
    const dx = this.deg2rad(bLng - aLng) * Math.cos(this.deg2rad((aLat + bLat) / 2));
    const dy = this.deg2rad(bLat - aLat);

    const dot = x * dx + y * dy;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? dot / lenSq : 0;
    t = Math.max(0, Math.min(1, t));

    const nearestLat = aLat + t * (bLat - aLat);
    const nearestLng = aLng + t * (bLng - aLng);

    return this.haversineDistanceKm(pLat, pLng, nearestLat, nearestLng);
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}

export const safetyService = new SafetyService();
