import { prisma } from '../../db/prisma.js';
import { RouteWaypoint, ChargingStopRecommendation, ConnectorType } from '@safarai/types';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

export interface CorridorFinderParams {
  waypoints: RouteWaypoint[];
  usableBatteryCapacityKwh: number;
  safetyMarginPercent: number;
  isChargingRequired: boolean;
  preferredConnector?: ConnectorType;
}

export class CorridorFinder {
  private static readonly MAX_CORRIDOR_SEARCH_DISTANCE_KM = 25.0;

  /**
   * Identifies candidate charging stations along the route polyline corridor
   * and recommends optimal charging stops if battery depletion is projected.
   */
  public static async findChargingStops(
    params: CorridorFinderParams
  ): Promise<ChargingStopRecommendation[]> {
    if (!params.waypoints || params.waypoints.length === 0) {
      return [];
    }

    // 1. Fetch active charging stations from database
    let stations: any[] = [];
    try {
      stations = await prisma.chargingStation.findMany({
        where: {
          status: 'ACTIVE',
        },
      });
    } catch {
      // Gracefully handle database downtime or unseeded database
      stations = [];
    }

    if (stations.length === 0) {
      return [];
    }

    // 2. Filter stations by proximity to route waypoints
    const candidates: Array<{
      station: (typeof stations)[0];
      waypointIndex: number;
      detourKm: number;
      arrivalSoc: number;
    }> = [];

    for (const station of stations) {
      const stationLat = Number(station.latitude);
      const stationLon = Number(station.longitude);

      let minDistanceKm = Infinity;
      let closestWaypointIdx = 0;

      for (let i = 0; i < params.waypoints.length; i++) {
        const wp = params.waypoints[i];
        const distKm = TopographicSynthesizer.calculateHaversineDistanceKm(
          wp.latitude,
          wp.longitude,
          stationLat,
          stationLon
        );

        if (distKm < minDistanceKm) {
          minDistanceKm = distKm;
          closestWaypointIdx = i;
        }
      }

      if (minDistanceKm <= this.MAX_CORRIDOR_SEARCH_DISTANCE_KM) {
        const waypoint = params.waypoints[closestWaypointIdx];
        candidates.push({
          station,
          waypointIndex: closestWaypointIdx,
          detourKm: Math.round(minDistanceKm * 10) / 10,
          arrivalSoc: waypoint.estimatedSocPercent,
        });
      }
    }

    if (candidates.length === 0) {
      return [];
    }

    // Sort candidate stations along route progression
    candidates.sort((a, b) => a.waypointIndex - b.waypointIndex);

    // If charging is required or SOC dips near reserve margin, select optimal stop
    const recommendations: ChargingStopRecommendation[] = [];

    if (params.isChargingRequired) {
      // Find the best charging stop before SOC drops below safety margin (e.g. 15%)
      // Prioritize stations with high power (kW) and arrival SOC between 15% and 30%
      let chosenCandidate = candidates.find(
        (c) => c.arrivalSoc >= params.safetyMarginPercent && c.arrivalSoc <= 35
      );

      // Fallback: pick the closest candidate before battery depletion
      if (!chosenCandidate) {
        chosenCandidate = candidates.filter((c) => c.arrivalSoc >= 5)[0] || candidates[0];
      }

      if (chosenCandidate) {
        const station = chosenCandidate.station;
        const arrivalSoc = Math.max(5, chosenCandidate.arrivalSoc);
        const targetSoc = 80; // Standard DC fast charging sweet-spot
        const deltaSoc = Math.max(10, targetSoc - arrivalSoc);
        const energyNeededKwh = (deltaSoc / 100) * params.usableBatteryCapacityKwh;
        const powerKw = Number(station.maxPowerKw);
        const tariff = Number(station.tariffPerKwh);

        // Charging duration calculation with 1.1x BMS curve tapering factor
        const chargeHours = (energyNeededKwh / powerKw) * 1.1;
        const estimatedMinutes = Math.max(15, Math.round(chargeHours * 60));
        const estimatedCost = Math.round(energyNeededKwh * tariff * 100) / 100;

        const connector = (
          station.connectorTypes.includes(params.preferredConnector as any)
            ? params.preferredConnector
            : station.connectorTypes[0]
        ) as ConnectorType;

        recommendations.push({
          stationId: station.id,
          stationName: station.name,
          networkName: station.networkName,
          latitude: Number(station.latitude),
          longitude: Number(station.longitude),
          detourDistanceKm: chosenCandidate.detourKm,
          arrivalSocPercent: arrivalSoc,
          targetSocPercent: targetSoc,
          estimatedChargeMinutes: estimatedMinutes,
          chargerPowerKw: powerKw,
          connectorType: connector,
          tariffPerKwh: tariff,
          estimatedCost,
        });
      }
    }

    return recommendations;
  }
}
