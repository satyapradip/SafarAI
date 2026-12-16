import { z } from 'zod';
import { providerJson, coalesce } from '../discovery-http.js';
import type { LngLat } from './geo.js';

const sample = z.object({
  elevation: z.number().min(-500).max(9000),
  location: z.object({ lat: z.number(), lng: z.number() }),
});

// A licensed or self-hosted OpenTopoData dataset endpoint. Never mix providers within a profile.
export async function backupElevation(
  endpoint: string,
  points: LngLat[]
): Promise<number[] | null> {
  const locations = points.map(([lon, lat]) => lat + ',' + lon).join('|');
  try {
    return await coalesce('terrain:' + endpoint + locations, 3600000, async () => {
      const data = await providerJson(new URL(endpoint), {
        method: 'POST',
        body: new URLSearchParams({ locations }),
      });
      const parsed = z
        .object({ status: z.literal('OK'), results: z.array(sample).length(points.length) })
        .parse(data);
      return parsed.results.map(({ location, elevation }, i) => {
        if (
          Math.abs(location.lat - points[i][1]) > 0.00001 ||
          Math.abs(location.lng - points[i][0]) > 0.00001
        )
          throw new Error('Misaligned elevation');
        return elevation;
      });
    });
  } catch {
    return null;
  }
}
