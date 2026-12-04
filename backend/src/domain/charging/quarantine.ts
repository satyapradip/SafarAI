import { createHash } from 'node:crypto';
import { geodesicDistanceMeters } from '../../providers/routing/geo.js';
import {
  QuarantineReasonEnum,
  type IncomingQuarantineItem,
  type NormalizedStationRecord,
  type QuarantineReasonCode,
  type QuarantineSnapshot,
} from '../../providers/charging/charging-provider.js';
import type { ProviderSourceType } from '@safarai/types';
import { areSameProviderIdentity } from './station-identity.js';

/**
 * Coarse rectangular pre-filter covering Indian territory prior to future vetted polygon refinement.
 * This is NOT authoritative proof of Indian territory: neighbouring land and open sea inside the box
 * still require explicit country-code or polygon verification.
 */
export const INDIA_COUNTRY_BOUNDS = Object.freeze({
  minLat: 6.0,
  maxLat: 38.0,
  minLng: 68.0,
  maxLng: 98.0,
});

export interface GeoBounds {
  readonly minLat: number;
  readonly maxLat: number;
  readonly minLng: number;
  readonly maxLng: number;
}

const COUNTRY_BOUNDS_BY_ISO: ReadonlyMap<string, GeoBounds> = new Map([['IN', INDIA_COUNTRY_BOUNDS]]);

/** Stations within this radius from another record trigger a human-review quarantine signal, never an auto-merge. */
export const SPATIAL_REVIEW_RADIUS_METERS = 75;
/** Same/near-identical coordinate tolerance (<= 5 m) used to spot cloned coordinates across cities/states. */
export const COORDINATE_CLONE_DISTANCE_METERS = 5;

/** Grid step size (~11.12 m lat by ~22.24 m eq / ~17.5 m at 38 N lng) ensuring 3x3 cells cover <= 5 m. */
const COLLISION_GRID_LAT_STEP_DEG = 0.0001;
const COLLISION_GRID_LNG_STEP_DEG = 0.0002;
const HIGH_LATITUDE_GRID_THRESHOLD_DEG = 75;

const ISO_ALPHA2_RE = /^[A-Z]{2}$/;

export type CountryCodeParseResult =
  | { readonly status: 'MISSING' }
  | { readonly status: 'VALID'; readonly code: string }
  | { readonly status: 'MALFORMED'; readonly rawValue: string };

/** Normalizes ISO 3166-1 alpha-2 country metadata while preserving missing vs malformed distinctions. */
export function normalizeIsoCountryCode(raw: unknown): CountryCodeParseResult {
  if (raw === null || raw === undefined) return { status: 'MISSING' };
  if (typeof raw !== 'string') return { status: 'MALFORMED', rawValue: String(raw).slice(0, 32) };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { status: 'MISSING' };
  const upper = trimmed.toUpperCase();
  if (!ISO_ALPHA2_RE.test(upper)) {
    return { status: 'MALFORMED', rawValue: trimmed.slice(0, 32) };
  }
  return { status: 'VALID', code: upper };
}

export function getCountryGeoBounds(countryCode: string): GeoBounds | null {
  return COUNTRY_BOUNDS_BY_ISO.get(countryCode.toUpperCase()) ?? null;
}

export function isValidWgs84Coordinate(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude === 0 && longitude === 0) return false;
  return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function isCoordinateInBounds(latitude: number, longitude: number, bounds: GeoBounds = INDIA_COUNTRY_BOUNDS): boolean {
  return (
    latitude >= bounds.minLat &&
    latitude <= bounds.maxLat &&
    longitude >= bounds.minLng &&
    longitude <= bounds.maxLng
  );
}

export interface ExistingStationRef {
  readonly id: string;
  readonly provider: string | null;
  readonly providerStationId: string | null;
  readonly adminUserId: string | null;
  readonly sourceType: ProviderSourceType;
  readonly lastVerifiedAt: Date | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly name: string;
}

/**
 * Source priority order (Slice 2.5.22/2.5.26/2.5.27B): lower-trust directory feeds never overwrite
 * or deactivate operator-managed, admin-owned, or independently verified records.
 */
export const SOURCE_TRUST_RANK: Readonly<Record<ProviderSourceType, number>> = Object.freeze({
  MANUAL_VERIFIED: 60,
  OPERATOR_API: 50,
  OCPI: 45,
  BEE: 30,
  OPEN_CHARGE_MAP: 20,
  USER_REPORTED: 10,
});

export const ALL_PROVIDER_SOURCE_TYPES: readonly ProviderSourceType[] = Object.freeze([
  'MANUAL_VERIFIED',
  'OPERATOR_API',
  'OCPI',
  'BEE',
  'OPEN_CHARGE_MAP',
  'USER_REPORTED',
]);

/** Returns non-manual source types equal or lower in trust than `incomingSourceType` for DB filtering. */
export function getReconcilableSourceTypes(incomingSourceType: ProviderSourceType): ProviderSourceType[] {
  const rank = SOURCE_TRUST_RANK[incomingSourceType];
  return ALL_PROVIDER_SOURCE_TYPES.filter(
    (s) => s !== 'MANUAL_VERIFIED' && SOURCE_TRUST_RANK[s] <= rank,
  );
}

export function isStationProtectedFromSource(
  existing: Pick<ExistingStationRef, 'adminUserId' | 'lastVerifiedAt' | 'sourceType'>,
  incomingSourceType: ProviderSourceType,
): boolean {
  if (existing.adminUserId !== null || existing.lastVerifiedAt !== null) return true;
  return SOURCE_TRUST_RANK[existing.sourceType] > SOURCE_TRUST_RANK[incomingSourceType];
}

/**
 * Computes a deterministic deduplication key for unresolved (`PENDING_REVIEW`) quarantine issues.
 * - Uses `(provider, reason, stationKey, conflictingStationId)` so repeated scans of the same
 *   unresolved issue consolidate cleanly, independent conflicts stay separate, and un-IDed payloads
 *   distinguish distinct raw payloads via `rawPayloadHash`.
 */
export function computeQuarantineDedupKey(item: Pick<
  IncomingQuarantineItem,
  'provider' | 'providerStationId' | 'reason' | 'conflictingStationId' | 'rawPayloadHash' | 'rawName' | 'rawLatitude' | 'rawLongitude' | 'reasonDetail'
>): string {
  const normProvider = item.provider.trim().toLowerCase();
  const stationId = item.providerStationId?.trim();
  const payloadFingerprint =
    item.rawPayloadHash?.trim() ||
    createHash('sha256')
      .update(JSON.stringify([item.rawName ?? null, item.rawLatitude ?? null, item.rawLongitude ?? null, item.reasonDetail]))
      .digest('hex');

  const identityPart = stationId ? `station:${stationId}` : `anon:${payloadFingerprint}`;
  const conflictPart = item.conflictingStationId?.trim() || '__none__';

  return createHash('sha256')
    .update(JSON.stringify([normProvider, item.reason, identityPart, conflictPart]))
    .digest('hex');
}

/** Merges subsequent detection metadata into `rawSnapshot` while preserving initial baseline facts. */
export function mergeQuarantineSnapshot(
  existingSnapshot: QuarantineSnapshot | null | undefined,
  incomingSnapshot: QuarantineSnapshot | null | undefined,
  detection: {
    readonly detectedAt: Date;
    readonly rawPayloadHash: string | null;
    readonly reasonDetail: string;
  },
): QuarantineSnapshot {
  const base = existingSnapshot && typeof existingSnapshot === 'object' ? existingSnapshot : {};
  const next = incomingSnapshot && typeof incomingSnapshot === 'object' ? incomingSnapshot : {};
  return {
    ...base,
    latestDetectedAt: detection.detectedAt.toISOString(),
    latestRawPayloadHash: detection.rawPayloadHash,
    latestReasonDetail: detection.reasonDetail,
    latestObservation: next,
  };
}

export interface CollisionDetectionResult {
  readonly clean: readonly NormalizedStationRecord[];
  readonly quarantined: readonly IncomingQuarantineItem[];
}

export interface ScanRecordEntry {
  readonly record: NormalizedStationRecord;
  readonly pageIndex?: number;
}

function normLocToken(val: string | null | undefined): string {
  return (val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

interface CoordPointGroup {
  readonly provider: string;
  readonly lat: number;
  readonly lng: number;
  readonly entries: Array<{ readonly index: number; readonly pageIndex: number | null; readonly record: NormalizedStationRecord }>;
}

class UnionFind {
  private readonly parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root];
    let cur = x;
    while (cur !== root) {
      const next = this.parent[cur];
      this.parent[cur] = root;
      cur = next;
    }
    return root;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

/**
 * Scan-wide collision evaluator with two-stage `O(n)` spatial grid bucketing (for bounded local density):
 * - Accumulates records across multiple HTTP pages before evaluating collisions so clones split across
 *   pages cannot slip past single-page boundaries.
 * - Compares strictly WITHIN the same `provider` (cross-provider proximity at a site is handled as
 *   a review signal in `evaluateIncomingStationPlacement`, never falsely flagged as a provider clone bug).
 * - Flags `SUSPECTED_COORDINATE_COLLISION` ONLY when records within `<= 5 m` conflict on normalized
 *   `town` or `stateOrProvince` (`>= 2` distinct localities). Legitimate co-located hubs (even `3+`
 *   chargers sharing mall coordinates in the same city/state) remain `clean`.
 *
 * Limitation (no DB query here): cross-scan collisions spanning separate incremental delta runs
 * still require PostGIS/DB-side `ST_DWithin <= 5 m` correlation against stored `charging_stations`.
 */
export class ScanCollisionEvaluator {
  private readonly items: Array<{ readonly pageIndex: number | null; readonly record: NormalizedStationRecord }> = [];
  private nextPageIndex = 0;

  addPage(records: readonly NormalizedStationRecord[], pageIndex?: number): this {
    const pIdx = pageIndex ?? this.nextPageIndex++;
    for (const record of records) {
      this.items.push({ pageIndex: pIdx, record });
    }
    return this;
  }

  evaluate(now: Date = new Date()): CollisionDetectionResult {
    const n = this.items.length;
    if (n === 0) return { clean: [], quarantined: [] };

    // Stage 1: O(n) exact-point grouping per `(provider, lat.toFixed(6), lng.toFixed(6))`.
    // Eliminates quadratic pair checks even if thousands of cloned stations pin onto one coordinate.
    const pointGroups: CoordPointGroup[] = [];
    const exactPointMap = new Map<string, number>();

    for (let i = 0; i < n; i++) {
      const { record, pageIndex } = this.items[i];
      const exactKey = `${record.provider}::${record.latitude.toFixed(6)},${record.longitude.toFixed(6)}`;
      let groupIdx = exactPointMap.get(exactKey);
      if (groupIdx === undefined) {
        groupIdx = pointGroups.length;
        exactPointMap.set(exactKey, groupIdx);
        pointGroups.push({
          provider: record.provider,
          lat: record.latitude,
          lng: record.longitude,
          entries: [],
        });
      }
      pointGroups[groupIdx].entries.push({ index: i, pageIndex, record });
    }

    // Stage 2: O(G) spatial hash grid bucketing on unique `(provider, point)` groups with 3x3 lookup.
    const grid = new Map<string, number[]>();
    const polarFallbackIndicesByProvider = new Map<string, number[]>();
    const cellCoords = new Array<{ readonly latCell: number; readonly lngCell: number; readonly isPolar: boolean }>(pointGroups.length);

    for (let g = 0; g < pointGroups.length; g++) {
      const grp = pointGroups[g];
      if (Math.abs(grp.lat) > HIGH_LATITUDE_GRID_THRESHOLD_DEG) {
        cellCoords[g] = { latCell: 0, lngCell: 0, isPolar: true };
        const list = polarFallbackIndicesByProvider.get(grp.provider) ?? [];
        list.push(g);
        polarFallbackIndicesByProvider.set(grp.provider, list);
        continue;
      }
      const latCell = Math.floor(grp.lat / COLLISION_GRID_LAT_STEP_DEG);
      const lngCell = Math.floor(grp.lng / COLLISION_GRID_LNG_STEP_DEG);
      cellCoords[g] = { latCell, lngCell, isPolar: false };
      const cellKey = `${grp.provider}::${latCell}:${lngCell}`;
      const bucket = grid.get(cellKey);
      if (bucket) bucket.push(g);
      else grid.set(cellKey, [g]);
    }

    const uf = new UnionFind(pointGroups.length);

    for (let g = 0; g < pointGroups.length; g++) {
      const grp = pointGroups[g];
      const cell = cellCoords[g];
      if (cell.isPolar) {
        for (const otherIdx of polarFallbackIndicesByProvider.get(grp.provider) ?? []) {
          if (otherIdx <= g) continue;
          const other = pointGroups[otherIdx];
          if (geodesicDistanceMeters([grp.lng, grp.lat], [other.lng, other.lat]) <= COORDINATE_CLONE_DISTANCE_METERS) {
            uf.union(g, otherIdx);
          }
        }
        continue;
      }

      for (let dLat = -1; dLat <= 1; dLat++) {
        for (let dLng = -1; dLng <= 1; dLng++) {
          const neighborKey = `${grp.provider}::${cell.latCell + dLat}:${cell.lngCell + dLng}`;
          const neighbors = grid.get(neighborKey);
          if (!neighbors) continue;
          for (const otherIdx of neighbors) {
            if (otherIdx <= g) continue;
            const other = pointGroups[otherIdx];
            if (geodesicDistanceMeters([grp.lng, grp.lat], [other.lng, other.lat]) <= COORDINATE_CLONE_DISTANCE_METERS) {
              uf.union(g, otherIdx);
            }
          }
        }
      }
    }

    // Collect connected components across unique point groups and evaluate cross-locality clones.
    const components = new Map<number, number[]>();
    for (let g = 0; g < pointGroups.length; g++) {
      const root = uf.find(g);
      const list = components.get(root);
      if (list) list.push(g);
      else components.set(root, [g]);
    }

    const quarantineReasonByItemIndex = new Map<
      number,
      { readonly reasonDetail: string; readonly peerStationIds: readonly string[]; readonly towns: readonly string[]; readonly states: readonly string[] }
    >();

    for (const groupIndices of components.values()) {
      const distinctIds = new Set<string>();
      const distinctTowns = new Set<string>();
      const distinctStates = new Set<string>();
      const entries: CoordPointGroup['entries'] = [];

      for (const gIdx of groupIndices) {
        for (const entry of pointGroups[gIdx].entries) {
          entries.push(entry);
          distinctIds.add(entry.record.providerStationId);
          const town = normLocToken(entry.record.town);
          const state = normLocToken(entry.record.stateOrProvince);
          if (town) distinctTowns.add(town);
          if (state) distinctStates.add(state);
        }
      }

      if (distinctIds.size < 2) continue;

      const crossLocalityClone = distinctStates.size > 1 || distinctTowns.size > 1;
      if (!crossLocalityClone) continue;

      const townsList = [...distinctTowns].sort();
      const statesList = [...distinctStates].sort();
      const sortedIds = [...distinctIds].sort();
      const reasonDetail =
        `Suspected cross-locality coordinate collision within ${COORDINATE_CLONE_DISTANCE_METERS}m: ` +
        `${sortedIds.length} distinct station IDs share coordinates across differing localities ` +
        `(towns=[${townsList.join(', ')}], states=[${statesList.join(', ')}])`;

      for (const entry of entries) {
        quarantineReasonByItemIndex.set(entry.index, {
          reasonDetail,
          peerStationIds: sortedIds.filter((id) => id !== entry.record.providerStationId).slice(0, 20),
          towns: townsList,
          states: statesList,
        });
      }
    }

    const clean: NormalizedStationRecord[] = [];
    const quarantined: IncomingQuarantineItem[] = [];

    for (let i = 0; i < n; i++) {
      const { record, pageIndex } = this.items[i];
      const info = quarantineReasonByItemIndex.get(i);
      if (!info) {
        clean.push(record);
        continue;
      }
      quarantined.push({
        provider: record.provider,
        sourceType: record.sourceType,
        sourceProviderId: record.attribution.sourceProviderId,
        providerStationId: record.providerStationId,
        rawName: record.name,
        rawLatitude: record.latitude,
        rawLongitude: record.longitude,
        reason: QuarantineReasonEnum.SUSPECTED_COORDINATE_COLLISION,
        reasonDetail: info.reasonDetail,
        conflictingStationId: null,
        detectedAt: now,
        rawPayloadHash: record.attribution.rawPayloadHash,
        rawSnapshot: {
          provider: record.provider,
          providerStationId: record.providerStationId,
          town: record.town,
          stateOrProvince: record.stateOrProvince,
          latitude: record.latitude,
          longitude: record.longitude,
          pageIndex,
          peerStationIds: [...info.peerStationIds],
          conflictingTowns: [...info.towns],
          conflictingStates: [...info.states],
        },
      });
    }

    return { clean, quarantined };
  }
}

export function createScanCollisionEvaluator(): ScanCollisionEvaluator {
  return new ScanCollisionEvaluator();
}

/** Evaluates a full scan-wide slice (or single batch in unit checks) using the grid-bucketed evaluator. */
export function evaluateScanCoordinateCollisions(
  records: readonly NormalizedStationRecord[],
  now: Date = new Date(),
): CollisionDetectionResult {
  return new ScanCollisionEvaluator().addPage(records, 0).evaluate(now);
}

/** Backwards-compatible alias for `evaluateScanCoordinateCollisions`. Prefer `ScanCollisionEvaluator` across multi-page scans. */
export function detectBatchCoordinateCollisions(
  records: readonly NormalizedStationRecord[],
  now: Date = new Date(),
): CollisionDetectionResult {
  return evaluateScanCoordinateCollisions(records, now);
}

export type PlacementDecision =
  | { readonly action: 'CREATE' }
  | { readonly action: 'UPDATE_SAME_PROVIDER'; readonly targetStationId: string }
  | {
      readonly action: 'QUARANTINE';
      readonly item: IncomingQuarantineItem;
    };

function buildQuarantine(
  incoming: NormalizedStationRecord,
  reason: QuarantineReasonCode,
  reasonDetail: string,
  conflictingStationId: string | null,
  now: Date,
): IncomingQuarantineItem {
  return {
    provider: incoming.provider,
    sourceType: incoming.sourceType,
    sourceProviderId: incoming.attribution.sourceProviderId,
    providerStationId: incoming.providerStationId,
    rawName: incoming.name,
    rawLatitude: incoming.latitude,
    rawLongitude: incoming.longitude,
    reason,
    reasonDetail,
    conflictingStationId,
    detectedAt: now,
    rawPayloadHash: incoming.attribution.rawPayloadHash,
    rawSnapshot: {
      provider: incoming.provider,
      providerStationId: incoming.providerStationId,
      name: incoming.name,
      latitude: incoming.latitude,
      longitude: incoming.longitude,
    },
  };
}

/**
 * Evaluates a clean incoming station against existing DB records.
 * - Matches exact `(provider, providerStationId)` first (and shields higher-trust/admin rows from overwrite).
 * - Flags `<= 75 m` spatial neighbors for human review (`SPATIAL_PROXIMITY_REVIEW`) instead of auto-merging.
 * - If `approvedDistinctKeys` contains `provider::providerStationId` from an explicit prior `RESOLVED_NEW_STATION`
 *   decision, allows creation without re-quarantining against nearby co-located hubs.
 */
export function evaluateIncomingStationPlacement(
  incoming: NormalizedStationRecord,
  existingStations: readonly ExistingStationRef[],
  options: {
    readonly spatialReviewRadiusMeters?: number;
    readonly now?: Date;
    readonly approvedDistinctKeys?: ReadonlySet<string>;
  } = {},
): PlacementDecision {
  const now = options.now ?? new Date();
  const radiusMeters = options.spatialReviewRadiusMeters ?? SPATIAL_REVIEW_RADIUS_METERS;

  const exactMatch = existingStations.find((ex) =>
    areSameProviderIdentity(
      { provider: ex.provider, providerStationId: ex.providerStationId },
      { provider: incoming.provider, providerStationId: incoming.providerStationId },
    ),
  );

  if (exactMatch) {
    if (isStationProtectedFromSource(exactMatch, incoming.sourceType)) {
      return {
        action: 'QUARANTINE',
        item: buildQuarantine(
          incoming,
          QuarantineReasonEnum.CONFLICTING_PROVIDER_IDENTITY,
          `Protected station ${exactMatch.id} cannot be overwritten by ${incoming.sourceType}`,
          exactMatch.id,
          now,
        ),
      };
    }
    return { action: 'UPDATE_SAME_PROVIDER', targetStationId: exactMatch.id };
  }

  const incomingKey = `${incoming.provider.trim().toLowerCase()}::${incoming.providerStationId.trim()}`;
  if (options.approvedDistinctKeys?.has(incomingKey)) {
    return { action: 'CREATE' };
  }

  let nearestConflict: { readonly station: ExistingStationRef; readonly distanceMeters: number } | null = null;
  for (const ex of existingStations) {
    const dist = geodesicDistanceMeters([incoming.longitude, incoming.latitude], [ex.longitude, ex.latitude]);
    if (dist <= radiusMeters && (!nearestConflict || dist < nearestConflict.distanceMeters)) {
      nearestConflict = { station: ex, distanceMeters: dist };
    }
  }

  if (nearestConflict) {
    return {
      action: 'QUARANTINE',
      item: buildQuarantine(
        incoming,
        QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
        `Within ${Math.round(nearestConflict.distanceMeters)}m (<= ${radiusMeters}m review threshold) of existing station ${nearestConflict.station.id}; requires review instead of auto-merge`,
        nearestConflict.station.id,
        now,
      ),
    };
  }

  return { action: 'CREATE' };
}
