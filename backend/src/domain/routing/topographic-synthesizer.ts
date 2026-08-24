import { RouteStepInput } from '../prediction/range-predictor.js';

export class TopographicSynthesizer {
  private static readonly EARTH_RADIUS_KM = 6371;

  /**
   * Calculates Great-Circle Haversine distance between two coordinates in kilometers
   */
  public static calculateHaversineDistanceKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return this.EARTH_RADIUS_KM * c;
  }

  /**
   * Deterministically synthesizes an elevation for a given coordinate.
   * Leverages real-world Indian & global terrain heuristics:
   * Coastal regions near Mumbai/Goa/Chennai: 5-50m
   * Western Ghats (e.g. Khandala/Lonavala): 550-700m
   * Deccan Plateau (Pune/Bangalore/Hyderabad): 500-900m
   */
  public static synthesizeElevationMeters(lat: number, lon: number): number {
    // Distance from coast heuristic (Western India / Mumbai meridian ~72.8 E)
    const lonDeltaFromCoast = Math.max(0, lon - 72.8);
    
    // Ghats ridge peaks around lon 73.3 - 73.5
    let elevation = 15.0; // Sea level base

    if (lonDeltaFromCoast > 0) {
      if (lonDeltaFromCoast < 0.4) {
        // Coastal plain rising to foothills (15m to 85m)
        elevation = 15 + (lonDeltaFromCoast / 0.4) * 70;
      } else if (lonDeltaFromCoast <= 0.7) {
        // Steep Western Ghats ridge (e.g. Khandala / Lonavala: 85m climbing to 650m)
        const climbFraction = (lonDeltaFromCoast - 0.4) / 0.3;
        elevation = 85 + climbFraction * 565; // Rises to 650m
      } else {
        // Deccan plateau tableland (560m - 620m)
        const plateauFraction = Math.min(1.0, (lonDeltaFromCoast - 0.7) / 0.5);
        elevation = 650 - plateauFraction * 90; // ~560m (Pune plateau)
      }
    }

    // Add deterministic micro-relief variation based on coordinate hash
    const microWave = Math.sin(lat * 100) * 12 + Math.cos(lon * 100) * 8;
    return Math.max(5, Math.round(elevation + microWave));
  }

  /**
   * Generates a realistic synthetic route geometry and step inputs between two points
   */
  public static generateSyntheticRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number }
  ): {
    totalDistanceKm: number;
    totalDurationMinutes: number;
    coordinates: [number, number][]; // [lon, lat]
    steps: RouteStepInput[];
  } {
    const directDistanceKm = this.calculateHaversineDistanceKm(
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude
    );

    // Road winding factor (real driving distance is typically 1.2x - 1.35x crow-flies)
    const roadWindingFactor = 1.25;
    const totalDistanceKm = Math.round(directDistanceKm * roadWindingFactor * 100) / 100;

    // Determine number of segments (~3 to 5 km per segment, minimum 6 segments)
    const segmentCount = Math.max(6, Math.min(40, Math.ceil(totalDistanceKm / 4)));
    const coordinates: [number, number][] = [];
    const steps: RouteStepInput[] = [];

    const startElev = this.synthesizeElevationMeters(origin.latitude, origin.longitude);
    const endElev = this.synthesizeElevationMeters(destination.latitude, destination.longitude);

    let prevCoord: [number, number] = [origin.longitude, origin.latitude];
    let prevElev = startElev;
    coordinates.push(prevCoord);

    for (let i = 1; i <= segmentCount; i++) {
      const fraction = i / segmentCount;

      // Add a slight realistic bezier curve perpendicular to direct line
      const curvature = Math.sin(fraction * Math.PI) * 0.015;
      const interpLat = origin.latitude + (destination.latitude - origin.latitude) * fraction + curvature;
      const interpLon = origin.longitude + (destination.longitude - origin.longitude) * fraction + curvature * 0.5;

      const currentCoord: [number, number] = [
        Math.round(interpLon * 100000) / 100000,
        Math.round(interpLat * 100000) / 100000,
      ];
      coordinates.push(currentCoord);

      const segmentDistanceKm = totalDistanceKm / segmentCount;
      // Synthesize realistic speeds: 45 km/h in city/ghat, 85 km/h on expressways
      const segmentSpeedKmh = fraction > 0.2 && fraction < 0.8 ? 80 : 50;
      const segmentDurationMinutes = (segmentDistanceKm / segmentSpeedKmh) * 60;

      const currentElev =
        i === segmentCount
          ? endElev
          : this.synthesizeElevationMeters(currentCoord[1], currentCoord[0]);

      steps.push({
        distanceKm: Math.round(segmentDistanceKm * 100) / 100,
        durationMinutes: Math.round(segmentDurationMinutes * 10) / 10,
        averageSpeedKmh: segmentSpeedKmh,
        startElevationMeters: prevElev,
        endElevationMeters: currentElev,
        startCoordinate: prevCoord,
        endCoordinate: currentCoord,
      });

      prevCoord = currentCoord;
      prevElev = currentElev;
    }

    const totalDurationMinutes = steps.reduce((sum, s) => sum + s.durationMinutes, 0);

    return {
      totalDistanceKm,
      totalDurationMinutes: Math.round(totalDurationMinutes),
      coordinates,
      steps,
    };
  }

  private static toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }
}
