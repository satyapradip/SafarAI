import { z } from 'zod';
import type { ConnectorType, DiscoveryPoint } from '@safarai/types';
import { position } from '../../domain/charging/discovery.js';
import type { RoutePolyline } from '../../domain/routing/route-geometry.js';
import { coalesce, providerJson } from '../discovery-http.js';
import { listing, type Listing } from './discovery.js';

// An independent republication. Pin the snapshot so a change in provenance requires review.
export const INDIA_SOURCE = 'India directory (BEE, Oct 2025)';
const endpoint = 'https://ev-charging-stations-api.vercel.app/v1/stations/near';
const page = z.object({
  success: z.literal(true),
  data: z.array(z.unknown()).max(100),
  meta: z.object({
    source: z.object({
      publisher: z.literal(
        'Bureau of Energy Efficiency (BEE), Ministry of Power, Government of India'
      ),
      snapshot_label: z.literal('till 26th October 2025'),
    }),
  }),
});
const label = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .regex(/^[^<>\p{Cc}]+$/u);
const site = z.object({
  operator: label,
  address: label,
  latitude: z.number().min(6).max(38),
  longitude: z.number().min(68).max(98),
  location_quality: z.literal('ok'),
  mixed_admin: z.literal(false),
  vehicle_classes: z.array(z.string()).max(10),
  standards: z.array(z.string()).max(30),
});
const plugs = new Map<string, ConnectorType>([
  ['CCS2', 'CCS2'],
  ['CHADEMO', 'CHADEMO'],
  ['TYPE2_AC', 'TYPE2'],
]);

export function indiaListings(body: unknown): Listing[] {
  const rows = page.parse(body).data;
  const sites = rows.flatMap((raw) => {
    const parsed = site.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  if (rows.length && !sites.length) throw new Error('No usable directory records');
  // Some records place unrelated addresses on the same city centre. Drop ambiguous pins.
  const coords = (s: (typeof sites)[number]) =>
    [s.latitude.toFixed(4), s.longitude.toFixed(4)].join(',');
  const addresses = new Map<string, Set<string>>();
  for (const s of sites) {
    const key = coords(s);
    if (!addresses.has(key)) addresses.set(key, new Set());
    addresses.get(key)!.add(s.address.toLowerCase());
  }
  return sites.flatMap((s) => {
    if (
      !s.vehicle_classes.includes('car') ||
      addresses.get(coords(s))!.size > 1 ||
      /\b(private|residential|staff only|employees only)\b/i.test(s.address)
    )
      return [];
    const row = listing({ ...s, name: s.operator + ' · ' + s.address }, INDIA_SOURCE);
    row.snapshotDate = '2025-10-26';
    row.connectors = [...new Set(s.standards.flatMap((key) => plugs.get(key) ?? []))];
    // Never infer an individual plug's power from the maximum across a multi-plug site.
    return [row];
  });
}

export function indiaQueries(origin: DiscoveryPoint, radiusKm: number, line?: RoutePolyline) {
  if (!line) return [{ center: origin, radiusKm }];
  // Sample at most eight sections. The final shortlist checks the full route and exact radius.
  const count = Math.max(1, Math.min(8, Math.ceil(line.totalMeters / 130000)));
  const length = line.totalMeters / count;
  return Array.from({ length: count }, (_, i) => ({
    center: position(line, (i + 0.5) * length),
    radiusKm: radiusKm + length / 2000,
  }));
}

// Per-process sliding window below the published 100 calls per 15 min, including retries.
const calls: number[] = [];
function reserveCall() {
  const now = Date.now();
  while (calls.length && calls[0] <= now - 900000) calls.shift();
  if (calls.length >= 45) throw new Error('Directory budget reached');
  calls.push(now);
}

export function nearbyIndia(center: DiscoveryPoint, radiusKm: number, connectors: ConnectorType[]) {
  const url = new URL(endpoint);
  const round = (n: number) => (Math.round(n * 20) / 20).toFixed(2);
  url.search = new URLSearchParams({
    lat: round(center.latitude),
    lng: round(center.longitude),
    vehicle: 'car',
    limit: '100',
    radius: String(Math.min(100, Math.ceil(radiusKm + 5))),
  }).toString();
  const only = connectors.length === 1 && [...plugs].find(([, value]) => value === connectors[0]);
  if (only) url.searchParams.set('connector', only[0]);
  return coalesce('india:' + url.search, 900000, async () => {
    reserveCall();
    return indiaListings(await providerJson(url));
  });
}
