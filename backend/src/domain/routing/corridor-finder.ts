import { stationRepository, toStationDto } from '../../repositories/index.js';
import { RouteWaypoint, ChargingStopRecommendation, ConnectorType } from '@safarai/types';
import { TopographicSynthesizer } from './topographic-synthesizer.js';

export interface CorridorFinderParams {
  waypoints: RouteWaypoint[];
  coordinates?: [number, number][]; // [longitude, latitude] GeoJSON polyline
  usableBatteryCapacityKwh: number;
  safetyMarginPercent: number;
  isChargingRequired: boolean;
  preferredConnector?: ConnectorType;
}

export interface BmsChargeCalculationParams {
  arrivalSocPercent: number;
  targetSocPercent?: number;
  usableCapacityKwh: number;
  chargerPowerKw: number;
  tariffPerKwh: number;
}

export interface BmsChargeCalculationResult {
  estimatedMinutes: number;
  energyDeliveredKwh: number;
  estimatedCost: number;
}

/**
 * Station facts the planner may rely on. `null` = UNKNOWN. Stations missing power, tariff or
 * connector facts cannot be costed deterministically and are never recommended.
 */
export interface CorridorStation {
  id: string;
  name: string;
  networkName: string;
  latitude: number;
  longitude: number;
  connectorTypes: ConnectorType[];
  maxPowerKw: number | null;
  tariffPerKwh: number | null;
}

export class CorridorFinder {
  public static readonly MAX_CORRIDOR_SEARCH_DISTANCE_KM = 25.0;
  public static readonly TARGET_SOC_PERCENT = 80;
  public static readonly BMS_TAPER_FACTOR = 1.35; // 1.35x average slowdown in 60%->80% taper zone
  public static readonly HANDSHAKE_OVERHEAD_MINUTES = 5;

  /**
   * Calculates non-linear BMS charging duration and cost from arrival SOC to target SOC (default 80%).
   * - Bulk phase (arrivalSoc -> 60%): 100% nominal acceptance power.
   * - Taper phase (60% -> 80%): Non-linear current reduction due to cell polarization, averaging 1.35x time penalty.
   * - Connection & handshake overhead: 5 minutes.
   */
  public static calculateBmsChargeTimeAndCost(
    params: BmsChargeCalculationParams
  ): BmsChargeCalculationResult {
    const targetSoc = params.targetSocPercent ?? this.TARGET_SOC_PERCENT;
    const cappedArrivalSoc = Math.max(0, Math.min(params.arrivalSocPercent, targetSoc));
    const effectivePowerKw = Math.max(15, params.chargerPowerKw);

    // 1. Bulk Phase: Arrival SOC up to 60% (or targetSoc, whichever is lower)
    const bulkEndSoc = Math.min(targetSoc, 60);
    const bulkDeltaSoc = Math.max(0, bulkEndSoc - cappedArrivalSoc);
    const bulkEnergyKwh = (bulkDeltaSoc / 100) * params.usableCapacityKwh;
    const bulkHours = bulkEnergyKwh / effectivePowerKw;

    // 2. Taper Phase: From max(arrivalSoc, 60%) up to targetSoc
    const taperStartSoc = Math.max(cappedArrivalSoc, 60);
    const taperDeltaSoc = Math.max(0, targetSoc - taperStartSoc);
    const taperEnergyKwh = (taperDeltaSoc / 100) * params.usableCapacityKwh;
    const taperHours = (taperEnergyKwh / effectivePowerKw) * this.BMS_TAPER_FACTOR;

    const totalEnergyKwh = Math.round((bulkEnergyKwh + taperEnergyKwh) * 100) / 100;
    const rawMinutes = (bulkHours + taperHours) * 60 + this.HANDSHAKE_OVERHEAD_MINUTES;
    const estimatedMinutes = Math.max(15, Math.round(rawMinutes));
    const estimatedCost = Math.round(totalEnergyKwh * params.tariffPerKwh * 100) / 100;

    return {
      estimatedMinutes,
      energyDeliveredKwh: totalEnergyKwh,
      estimatedCost,
    };
  }

  /**
   * Samples a coordinate array down to a manageable size for PostGIS queries.
   */
  private static sampleCoordinates(
    coords: [number, number][],
    maxPoints: number = 60
  ): [number, number][] {
    if (coords.length <= maxPoints) return coords;
    const step = (coords.length - 1) / (maxPoints - 1);
    const result: [number, number][] = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      result.push(coords[Math.round(i * step)]);
    }
    result.push(coords[coords.length - 1]);
    return result;
  }

  /**
   * Fetches active stations along corridor, prioritizing PostGIS ST_DWithin
   * and falling back to in-memory proximity matching.
   */
  public static async fetchCorridorStations(
    coordinates?: [number, number][]
  ): Promise<CorridorStation[]> {
    try {
      let rows;
      if (coordinates && coordinates.length >= 2) {
        const sampled = this.sampleCoordinates(coordinates, 50);
        const lineStringGeoJson = JSON.stringify({ type: 'LineString', coordinates: sampled });
        const bufferMeters = this.MAX_CORRIDOR_SEARCH_DISTANCE_KM * 1000;

        const timeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('PostGIS query timeout')), 1500)
        );
        const hits = await Promise.race([
          stationRepository.findIdsAlongCorridor(lineStringGeoJson, bufferMeters),
          timeout,
        ]);
        rows = await stationRepository.findManyByIds(hits.map((h) => h.id));
      } else {
        rows = await stationRepository.findMany({ status: 'ACTIVE' });
      }

      return rows.map((row) => {
        const dto = toStationDto(row);
        return {
          id: dto.id,
          name: dto.name,
          networkName: dto.networkName,
          latitude: dto.latitude,
          longitude: dto.longitude,
          connectorTypes: dto.connectorTypes,
          maxPowerKw: dto.maxPowerKw,
          tariffPerKwh: dto.tariffPerKwh,
        };
      });
    } catch {
      // Station data unavailable: report no candidates rather than inventing any.
      return [];
    }
  }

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

    const needsCharging =
      params.isChargingRequired ||
      params.waypoints.some((wp) => wp.estimatedSocPercent < params.safetyMarginPercent);

    if (!needsCharging) {
      return [];
    }

    // 1. Fetch stations via PostGIS buffer query or in-memory fallback
    const fetched = await this.fetchCorridorStations(params.coordinates);
    // Only stations with known power, tariff and connectors can be costed deterministically.
    const stations = fetched.filter(
      (st) => st.maxPowerKw !== null && st.tariffPerKwh !== null && st.connectorTypes.length > 0
    );
    if (stations.length === 0) {
      return [];
    }

    // 2. Map stations to closest route waypoints and calculate detour
    const candidateStations: Array<{
      station: (typeof stations)[0];
      waypointIndex: number;
      detourKm: number;
      distanceFromStartKm: number;
      hasPreferredConnector: boolean;
      powerKw: number;
    }> = [];

    const preferred = params.preferredConnector || 'CCS2';

    for (const station of stations) {
      const stationLat = station.latitude;
      const stationLon = station.longitude;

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
        const hasPreferredConnector = station.connectorTypes.includes(preferred);

        candidateStations.push({
          station,
          waypointIndex: closestWaypointIdx,
          detourKm: Math.round(minDistanceKm * 10) / 10,
          distanceFromStartKm: params.waypoints[closestWaypointIdx].distanceFromStartKm,
          hasPreferredConnector,
          powerKw: station.maxPowerKw as number,
        });
      }
    }

    if (candidateStations.length === 0) {
      return [];
    }

    // Sort candidate stations along route progression
    candidateStations.sort((a, b) => a.waypointIndex - b.waypointIndex);

    // 3. Multi-stop waypoint simulation
    const recommendations: ChargingStopRecommendation[] = [];
    const usedStationIds = new Set<string>();

    let simulatedSoc = params.waypoints[0].estimatedSocPercent;
    let lastWaypointIdx = 0;

    for (let i = 1; i < params.waypoints.length; i++) {
      const prevWp = params.waypoints[i - 1];
      const currWp = params.waypoints[i];

      // Track relative SOC consumption step
      const deltaSoc = prevWp.estimatedSocPercent - currWp.estimatedSocPercent;
      simulatedSoc -= deltaSoc;

      // When SOC drops below reserve margin (e.g. 15%), insert charging stop
      if (simulatedSoc < params.safetyMarginPercent && i > lastWaypointIdx) {
        // Search candidate stations between previous stop and current point with safe arrival (> 5%)
        const viableCandidates = candidateStations.filter((c) => {
          if (usedStationIds.has(c.station.id)) return false;
          // Must be positioned before or at the depletion waypoint
          return c.waypointIndex <= i && c.waypointIndex >= lastWaypointIdx;
        });

        // Best candidate prioritizes: preferred connector -> high power -> close detour
        viableCandidates.sort((a, b) => {
          if (a.hasPreferredConnector !== b.hasPreferredConnector) {
            return a.hasPreferredConnector ? -1 : 1;
          }
          if (b.powerKw !== a.powerKw) {
            return b.powerKw - a.powerKw; // Higher power first
          }
          return a.detourKm - b.detourKm;
        });

        let chosen = viableCandidates[0];

        // Fallback to any remaining candidate if none directly in window
        if (!chosen) {
          chosen = candidateStations.find((c) => !usedStationIds.has(c.station.id))!;
        }

        if (chosen) {
          usedStationIds.add(chosen.station.id);
          const station = chosen.station;

          const arrivalSoc = Math.max(5, Math.round(simulatedSoc));
          const targetSoc = this.TARGET_SOC_PERCENT;
          const powerKw = station.maxPowerKw as number;
          const tariff = station.tariffPerKwh as number;

          // Non-linear BMS charging duration calculation
          const bmsResult = this.calculateBmsChargeTimeAndCost({
            arrivalSocPercent: arrivalSoc,
            targetSocPercent: targetSoc,
            usableCapacityKwh: params.usableBatteryCapacityKwh,
            chargerPowerKw: powerKw,
            tariffPerKwh: tariff,
          });

          const connector: ConnectorType = station.connectorTypes.includes(preferred)
            ? preferred
            : station.connectorTypes[0];

          recommendations.push({
            stationId: station.id,
            stationName: station.name,
            networkName: station.networkName,
            latitude: station.latitude,
            longitude: station.longitude,
            detourDistanceKm: chosen.detourKm,
            arrivalSocPercent: arrivalSoc,
            targetSocPercent: targetSoc,
            estimatedChargeMinutes: bmsResult.estimatedMinutes,
            chargerPowerKw: powerKw,
            connectorType: connector,
            tariffPerKwh: tariff,
            estimatedCost: bmsResult.estimatedCost,
          });

          // Replenish simulated battery to 80% to continue route evaluation
          simulatedSoc = targetSoc;
          lastWaypointIdx = chosen.waypointIndex;
        }
      }
    }

    // Edge case: if charging is flagged required but no waypoint triggered (e.g. arrival is 14% at final stop)
    if (recommendations.length === 0 && params.isChargingRequired) {
      const best = candidateStations[candidateStations.length - 1] || candidateStations[0];
      if (best) {
        const station = best.station;
        const arrivalSoc = Math.max(5, Math.round(params.waypoints[params.waypoints.length - 1].estimatedSocPercent));
        const targetSoc = this.TARGET_SOC_PERCENT;
        const powerKw = station.maxPowerKw as number;
        const tariff = station.tariffPerKwh as number;

        const bmsResult = this.calculateBmsChargeTimeAndCost({
          arrivalSocPercent: arrivalSoc,
          targetSocPercent: targetSoc,
          usableCapacityKwh: params.usableBatteryCapacityKwh,
          chargerPowerKw: powerKw,
          tariffPerKwh: tariff,
        });

        const connector: ConnectorType = station.connectorTypes.includes(preferred)
          ? preferred
          : station.connectorTypes[0];

        recommendations.push({
          stationId: station.id,
          stationName: station.name,
          networkName: station.networkName,
          latitude: station.latitude,
          longitude: station.longitude,
          detourDistanceKm: best.detourKm,
          arrivalSocPercent: arrivalSoc,
          targetSocPercent: targetSoc,
          estimatedChargeMinutes: bmsResult.estimatedMinutes,
          chargerPowerKw: powerKw,
          connectorType: connector,
          tariffPerKwh: tariff,
          estimatedCost: bmsResult.estimatedCost,
        });
      }
    }

    return recommendations;
  }
}
