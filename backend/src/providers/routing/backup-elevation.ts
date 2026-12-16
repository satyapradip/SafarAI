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
  if (!points.length || points.length > 100) return null;
  // Repeated step boundaries need just one measurement. Re-expand in route order.
  const keys = points.map(([lon, lat]) => lat + ',' + lon);
  const unique = new Map(keys.map((key, i) => [key, points[i]]));
  const locations = [...unique.keys()].join('|');
  const samples = [...unique.values()];
  try {
    const profile = await coalesce('terrain:' + endpoint + '|' + locations, 3600000, async () => {
      const data = await providerJson(new URL(endpoint), {
        method: 'POST',
        body: new URLSearchParams({ locations }),
      });
      const parsed = z
        .object({ status: z.literal('OK'), results: z.array(sample).length(samples.length) })
        .parse(data);
      const heights = new Map<string, number>();
      parsed.results.forEach(({ location, elevation }, i) => {
        if (
          Math.abs(location.lat - samples[i][1]) > 0.00001 ||
          Math.abs(location.lng - samples[i][0]) > 0.00001
        )
          throw new Error('Misaligned elevation');
        heights.set(samples[i][1] + ',' + samples[i][0], elevation);
      });
      return heights;
    });
    return keys.map((key) => profile.get(key)!);
  } catch {
    return null;
  }
}
