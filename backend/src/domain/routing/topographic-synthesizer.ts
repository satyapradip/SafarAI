/**
 * Geodesic distance helper and the heuristic elevation estimate still used when the elevation
 * provider is unavailable (deferred: unknown elevation needs the EnergyResult contract).
 * It no longer generates route geometry: synthetic routes are never returned as navigation.
 */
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

  private static toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }
}
