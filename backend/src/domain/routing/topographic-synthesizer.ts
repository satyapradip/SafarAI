/**
 * Geodesic distance helper. It no longer generates route geometry or elevation: synthetic routes and
 * synthesized elevations are never returned as real data (DEC-046, DEC-048). The class name is kept
 * so existing importers do not change in this step.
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

  private static toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }
}
