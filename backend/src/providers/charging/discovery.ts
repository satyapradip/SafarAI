import { z } from 'zod';
import {
  type ConnectorType,
  type DiscoveryItem,
  type DiscoveryPoint,
  latitudeQuerySchema,
  longitudeQuerySchema,
} from '@safarai/types';
import { config } from '../../config/index.js';
import { providerJson, coalesce } from '../discovery-http.js';
import type { ChargingFetchRequest } from './charging-provider.js';
import { OcmStationProviderAdapter } from './ocm.adapter.js';

export type Listing = Omit<
  DiscoveryItem,
  'distanceMeters' | 'alongMeters' | 'roadMeters' | 'roadMinutes'
>;

export function listing(p: DiscoveryPoint & { name: string }, source: string): Listing {
  return {
    name: p.name.trim().slice(0, 200),
    latitude: p.latitude,
    longitude: p.longitude,
    source,
    fetchedAt: new Date().toISOString(),
    connectors: [],
    powerKw: null,
    status: 'UNKNOWN',
    observedAt: null,
    stationId: null,
  };
}

export function nearbyOcm(center: DiscoveryPoint, radiusKm: number) {
  // Centred on a small grid cell, with a margin. The service reapplies the exact distance test.
  const latitude = Number(center.latitude.toFixed(2)),
    longitude = Number(center.longitude.toFixed(2));
  const nearby = { latitude, longitude, radiusKm: radiusKm + 1 };
  return queryOcm(nearby);
}

export function queryOcm(nearby: NonNullable<ChargingFetchRequest['nearby']>) {
  return coalesce('ocm:' + JSON.stringify(nearby), 600_000, async () => {
    const adapter = new OcmStationProviderAdapter({
      apiKey: config.OPEN_CHARGE_MAP_API_KEY,
      timeoutMs: 4500,
    });
    const page = await adapter.fetchPage({
      countryCode: 'IN',
      nearby,
      maxResults: 'polyline' in nearby ? 100 : 50,
    });
    if (!page.ok) throw new Error('Directory unavailable');
    return page.records.map((r) => ({
      ...listing({ name: r.name, latitude: r.latitude, longitude: r.longitude }, r.sourceName),
      connectors: [...new Set(r.connectors.map((c) => c.connectorType))],
      powerKw: r.maxPowerKw,
      fetchedAt: r.fetchedAt.toISOString(),
    }));
  });
}

const coordinates = z.object({ lat: latitudeQuerySchema, lon: longitudeQuerySchema });
const osm = z.object({ elements: z.array(z.unknown()).max(100), remark: z.never().optional() });
const osmNode = coordinates.partial().extend({
  center: coordinates.optional(),
  tags: z.record(z.string(), z.string()),
});
const sockets: Record<string, ConnectorType> = {
  'socket:type2_combo': 'CCS2',
  'socket:type2': 'TYPE2',
  'socket:chademo': 'CHADEMO',
  'socket:type1': 'AC_TYPE1',
};
export async function nearbyOsm(
  endpoint: string,
  location: DiscoveryPoint | DiscoveryPoint[],
  radiusKm: number
) {
  const points = Array.isArray(location) ? location : [location];
  if (!points.length || points.length > 101) throw new Error('Invalid Overpass query length');
  const path = points.map((p) => [p.latitude.toFixed(5), p.longitude.toFixed(5)].join(',')).join(',');
  // Configured Overpass instance only. Keep ODbL data transient and attributed.
  const query =
    '[out:json][timeout:4];nwr["amenity"="charging_station"](around:' +
    radiusKm * 1000 +
    ',' +
    path +
    ');out center 100;';
  const body = osm.parse(
    await providerJson(
      new URL(endpoint),
      { method: 'POST', body: new URLSearchParams({ data: query }) },
      5000
    )
  );
  return body.elements.flatMap((item) => {
    const parsed = osmNode.safeParse(item);
    if (!parsed.success) return [];
    const { tags } = parsed.data;
    const { lat, lon } = parsed.data.center ?? parsed.data;
    const name = tags.name?.trim() || tags.operator?.trim() || 'Unnamed charging station';
    if (
      lat == null ||
      lon == null ||
      tags.disused === 'yes' ||
      tags.abandoned === 'yes' ||
      tags.operational_status === 'out_of_service' ||
      tags.construction === 'yes' ||
      (tags.access && !['customers', 'yes', 'permissive', 'public'].includes(tags.access))
    )
      return [];
    return [
      {
        ...listing(
          { latitude: lat, longitude: lon, name: name.slice(0, 200) },
          '© OpenStreetMap contributors (ODbL)'
        ),
        connectors: Object.entries(sockets)
          .filter(([k]) => /^(yes|[1-9]\d*)$/.test(tags[k] ?? ''))
          .map(([, v]) => v),
      },
    ];
  });
}

const standards = new Map<string, ConnectorType>([
  ['IEC_62196_T2_COMBO', 'CCS2'],
  ['IEC_62196_T2', 'TYPE2'],
  ['CHADEMO', 'CHADEMO'],
]);
const timestamp = z.string().datetime({ offset: true });
const evse = z.object({
  status: z.string(),
  last_updated: timestamp,
  connectors: z
    .array(
      z.object({
        standard: z.string(),
        max_electric_power: z.number().positive().max(2000000).nullish(),
      })
    )
    .max(50),
});
const site = z.object({
  publish: z.literal(true),
  country: z.literal('IND'),
  name: z.string().trim().min(1).max(200),
  coordinates: z.object({ latitude: latitudeQuerySchema, longitude: longitudeQuerySchema }),
  evses: z.array(evse).max(200),
});
export function operatorListings(body: unknown, now = Date.now()): Listing[] {
  const response = z
    .object({ status_code: z.literal(1000), data: z.array(z.unknown()).max(500) })
    .parse(body);
  return response.data.flatMap((raw) => {
    const r = site.safeParse(raw);
    if (!r.success) return [];
    const items = r.data.evses.filter((e) => !['REMOVED', 'PLANNED'].includes(e.status));
    if (!items.length) return [];
    const connectors = items.flatMap((e) => e.connectors);
    const type = connectors.flatMap((c) =>
      standards.has(c.standard) ? [standards.get(c.standard)!] : []
    );
    const result = listing({ name: r.data.name, ...r.data.coordinates }, 'Operator (OCPI)');
    if (items.every((e) => ['INOPERATIVE', 'OUTOFORDER'].includes(e.status))) return [];
    result.connectors = [...new Set(type)];
    result.powerKw =
      Math.max(0, ...connectors.map((c) => c.max_electric_power ?? 0)) / 1000 || null;
    // A fresh observation is station-wide only. Never imply the driver's connector is free.
    const fresh = items.filter(
      (e) => now >= Date.parse(e.last_updated) && now - Date.parse(e.last_updated) <= 120_000
    );
    const available = fresh.find((e) => e.status === 'AVAILABLE');
    if (available) {
      result.status = 'AVAILABLE';
      result.observedAt = new Date(available.last_updated).toISOString();
    } else if (
      fresh.length === items.length &&
      fresh.every((e) => ['CHARGING', 'BLOCKED', 'RESERVED'].includes(e.status))
    ) {
      result.status = 'OCCUPIED';
      result.observedAt = new Date(
        Math.min(...fresh.map((e) => Date.parse(e.last_updated)))
      ).toISOString();
    }
    return [result];
  });
}

export async function operatorFeed(url: string, token: string) {
  // Bounded partner snapshot. Never follow upstream pagination links carrying credentials.
  const { data, retrieved } = await coalesce('ocpi:' + url, 30_000, async () => ({
    retrieved: new Date().toISOString(),
    data: await providerJson(new URL(url), {
      headers: { Authorization: 'Token ' + token },
    }),
  }));
  return operatorListings(data).map((r) => ({ ...r, fetchedAt: retrieved }));
}
