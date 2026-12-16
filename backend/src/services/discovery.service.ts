import {
  discoveryResultSchema,
  type DiscoveryRequest,
  type DiscoveryItem,
  type DiscoveryPoint,
} from '@safarai/types';
import { INDIA_SOURCE, indiaQueries, nearbyIndia } from '../providers/charging/india-directory.js';
import { config } from '../config/index.js';
import { largestGapKm, position, rank, shortlist, spaced } from '../domain/charging/discovery.js';
import { encodePolyline } from '../providers/routing/polyline.js';
import {
  buildPolyline,
  simplifyForQuery,
  type RoutePolyline,
} from '../domain/routing/route-geometry.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import {
  listing,
  nearbyOcm,
  queryOcm,
  nearbyOsm,
  operatorFeed,
  type Listing,
} from '../providers/charging/discovery.js';
import { drivingLegs, nearbyOla } from '../providers/ola-discovery.js';
import { coalesce } from '../providers/discovery-http.js';
import { routeOutcomeError, routingService } from './routing.service.js';
import { stationService } from './station.service.js';

async function directory(request: DiscoveryRequest, line?: RoutePolyline, supplemental = false): Promise<Listing[]> {
  const connectors = supplemental ? [] : request.connectors;
  const limit = supplemental ? 25 : line ? 250 : 100;
  const corridor =
    line &&
    (await CorridorFinder.fetchCorridorStations(line, {
      radiusKm: request.radiusKm,
      connectors,
      limit,
    }));
  if (corridor && corridor.status !== 'AVAILABLE') throw new Error('Directory unavailable');
  const rows =
    corridor?.stations ??
    (await stationService.listStations({
      ...request.origin,
      radiusKm: request.radiusKm,
      limit,
      connectorTypes: connectors,
      status: 'ACTIVE',
    }));
  return rows.slice(0, limit).flatMap((s) => {
    if (supplemental && s.connectorTypes.length) return [];
    const { sourceName, fetchedAt, expiresAt } = s.provenance;
    if (expiresAt && Date.parse(expiresAt) <= Date.now()) return [];
    return [
      {
        ...listing({ name: s.name, latitude: s.latitude, longitude: s.longitude }, sourceName),
        fetchedAt,
        connectors: s.connectorTypes,
        powerKw: s.maxPowerKw,
        stationId: s.id,
      },
    ];
  });
}

const chargerTypes = ['ola-hypercharger', 'ola-mobility-fastcharger', 'ola-slowcharger'];
type Job = [string, () => Promise<Listing[]>];
function lookups(request: DiscoveryRequest, line?: RoutePolyline) {
  const jobs: Job[] = [];
  const { origin, radiusKm, kind } = request;
  const count = line ? Math.min(5, 1 + Math.ceil(line.totalMeters / (radiusKm * 1800))) : 1;
  const centers = line
    ? Array.from({ length: count }, (_, i) => position(line, line.totalMeters * (i / (count - 1))))
    : [origin];
  if (kind === 'chargers') {
    jobs.push(['SafarAI', () => directory(request, line)]);
    // Keep the connector-filtered database query and its entire result budget.
    // Sample separately so nearby untyped sites cannot crowd out matches.
    if (request.connectors.length) {
      jobs.push(['SafarAI (additional listings)', () => directory(request, line, true)]);
    }
    const { OCPI_LOCATIONS_URL: url, OCPI_TOKEN: token, OSM_OVERPASS_URL: osm } = config;
    if (url && token) jobs.push(['Operator', () => operatorFeed(url, token)]);
    const ocm = !!config.OPEN_CHARGE_MAP_API_KEY.trim();
    const simplified = line && (ocm || osm) ? simplifyForQuery(line) : undefined;
    if (simplified && simplified.points.length <= 401) {
      // Adjacent chunks share an endpoint. Every hit is checked against the full route later.
      const { points, maxDeviationMeters } = simplified;
      const radius = Math.ceil(radiusKm + (maxDeviationMeters + 2) / 1000);
      for (let start = 0; start < points.length - 1; start += 100) {
        const chunk = points.slice(start, start + 101);
        if (ocm) {
          const polyline = encodePolyline(chunk.map(([lng, lat]) => [lat, lng]));
          jobs.push(['Open Charge Map', () => queryOcm({ polyline, radiusKm: radius })]);
        }
        if (osm) {
          const path = chunk.map(([longitude, latitude]) => ({ latitude, longitude }));
          jobs.push(['OpenStreetMap', () => nearbyOsm(osm, path, radius)]);
        }
      }
    } else {
      for (const center of centers) {
        if (ocm) jobs.push(['Open Charge Map', () => nearbyOcm(center, radiusKm)]);
        if (osm) jobs.push(['OpenStreetMap', () => nearbyOsm(osm, center, radiusKm)]);
      }
    }
    if (config.INDIA_DIRECTORY_ENABLED === 'true') {
      for (const query of indiaQueries(origin, radiusKm, line)) {
        jobs.push([
          INDIA_SOURCE,
          () => nearbyIndia(query.center, query.radiusKm, request.connectors),
        ]);
      }
    }
  }
  if (config.OLA_DISCOVERY_ENABLED === 'true' && config.OLA_MAPS_API_KEY.trim()) {
    const locations =
      kind === 'chargers' ? [centers[Math.floor(centers.length / 2)]] : spaced(centers, 3);
    for (const point of locations)
      for (const type of kind === 'chargers' ? chargerTypes : [kind]) {
        jobs.push([
          'Ola Maps',
          async () => (await nearbyOla(point, type)).map((p) => listing(p, 'Ola Maps')),
        ]);
      }
  }
  return jobs;
}

export async function addRoadDistances(
  rows: DiscoveryItem[],
  origin: DiscoveryPoint,
  line?: RoutePolyline
) {
  const selected = line
    ? spaced(
        rows.filter((r) => r.alongMeters !== null),
        4
      )
    : rows.slice(0, 10);
  if (!selected.length) return;
  const anchors = line ? selected.map((r) => position(line, r.alongMeters!)) : [origin];
  const [out, back] = await Promise.all([
    drivingLegs(anchors, selected),
    line ? drivingLegs(selected, anchors) : undefined,
  ]);
  selected.forEach((row, i) => {
    const leg = out[i],
      reverse = back?.[i];
    if (!leg || (line && !reverse)) return;
    // A distant snapped road or a malformed result must not make access look shorter than the air distance.
    const meters = leg.meters + (reverse?.meters ?? 0);
    if (meters + 100 < row.distanceMeters * (line ? 2 : 1) * 0.99) return;
    row.roadMeters = Math.round(meters);
    row.roadMinutes = Math.ceil((leg.seconds + (reverse?.seconds ?? 0)) / 60);
  });
  rows.sort(rank);
}

async function run(request: DiscoveryRequest) {
  let line: RoutePolyline | undefined;
  if (request.destination) {
    const outcome = await routingService.calculate({
      origin: request.origin,
      destination: request.destination,
      profile: null,
    });
    if (outcome.route.status !== 'READY') throw routeOutcomeError(outcome.route, outcome.attempts);
    line = buildPolyline(outcome.route.data.geometry.coordinates);
  }
  const jobs = lookups(request, line);
  const failed = new Set<string>(),
    sources = new Set<string>();
  const listings: Listing[] = [];
  for (let i = 0; i < jobs.length; i += 4) {
    const batch = jobs.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map(async ([, fetch]) => fetch()));
    results.forEach((r, index) => {
      const [source] = batch[index];
      if (r.status === 'rejected') {
        failed.add(source);
        return;
      }
      sources.add(source);
      listings.push(...r.value);
    });
  }
  // Retain one complete observation per duplicate, preferring an operator's fresh evidence.
  listings.sort(
    (a, b) =>
      Number(!!a.snapshotDate) - Number(!!b.snapshotDate) ||
      Number(!!b.observedAt) - Number(!!a.observedAt) ||
      b.connectors.length - a.connectors.length
  );
  const ranked = shortlist(
    listings.filter(
      (r) => r.name && r.source && r.source.length <= 150 && (r.latitude !== 0 || r.longitude !== 0)
    ),
    request,
    line
  );
  // Unverified plugs never displace matches, consume the driving matrix budget
  // or close a gap between stations with a reported connector match.
  const filtered = request.kind === 'chargers' && request.connectors.length > 0;
  const unverified = filtered ? ranked.filter((r) => !r.connectors.length) : [];
  const regular = ranked.filter((r) => !r.snapshotDate && (!filtered || r.connectors.length));
  const items = line ? spaced(regular, 50) : regular.slice(0, 50);
  if (items.length && config.OLA_DISCOVERY_ENABLED === 'true' && config.OLA_MAPS_API_KEY.trim()) {
    try {
      await addRoadDistances(items, request.origin, line);
    } catch {
      failed.add('Ola road distances');
    }
  }
  const historical = ranked.filter((r) => r.snapshotDate);
  const remaining = 50 - items.length;
  const extra =
    line && remaining > 1 ? spaced(historical, remaining) : historical.slice(0, remaining);
  return discoveryResultSchema.parse({
    items: [...items, ...extra],
    unverifiedPlugs: (line ? spaced(unverified, 10) : unverified.slice(0, 10))
      .map((item) => ({ ...item, unverifiedPlug: true })),
    sources: [...sources],
    failedSources: [...failed],
    largestGapKm:
      line && request.kind === 'chargers' && sources.size ? largestGapKm(line, items) : null,
    placesEnabled: config.OLA_DISCOVERY_ENABLED === 'true' && !!config.OLA_MAPS_API_KEY.trim(),
    limited: Boolean(
      line ||
      sources.has(INDIA_SOURCE) ||
      failed.size ||
      !sources.size ||
      unverified.length > 10 ||
      ranked.length > 50 ||
      listings.length >= 50
    ),
    radiusKm: request.radiusKm,
  });
}

export function discover(request: DiscoveryRequest) {
  return coalesce('search:' + JSON.stringify(request), 0, () => run(request));
}
