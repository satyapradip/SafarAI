import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient, type ProviderSourceType } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';
import type {
  IncomingQuarantineItem,
  NormalizedStationRecord,
  QuarantineReasonCode,
} from '../providers/charging/charging-provider.js';
import {
  ProviderScanKindEnum,
  ProviderScanOutcomeEnum,
  evaluateStationReconciliation,
  type ProviderScanKind,
  type ProviderScanOutcome,
  type ScanCompletenessEvidence,
  type StationReconciliationState,
} from '../domain/charging/reconciliation.js';
import {
  computeQuarantineDedupKey,
  evaluateIncomingStationPlacement,
  getReconcilableSourceTypes,
  mergeQuarantineSnapshot,
  SPATIAL_REVIEW_RADIUS_METERS,
} from '../domain/charging/quarantine.js';
import type { StationStatus } from '@safarai/types';

export interface StartScanInput {
  readonly provider: string;
  readonly sourceType: ProviderSourceType;
  readonly scanKind: ProviderScanKind;
  readonly cursorIn?: string | null;
}

export interface FinishScanInput {
  readonly scanId: string;
  readonly scanKind: ProviderScanKind;
  readonly startedFromBeginning: boolean;
  readonly cursorIn?: string | null;
  readonly reachedEnd: boolean;
  readonly outcome: ProviderScanOutcome;
  readonly isComplete: boolean;
  readonly completedAt: Date;
  readonly cursorOut?: string | null;
  readonly sourceWatermark?: Date | null;
  readonly pagesFetched: number;
  readonly pagesFailed: number;
  readonly hasProcessingError?: boolean;
  readonly recordsObserved: number;
  readonly recordsCreated: number;
  readonly recordsUpdated: number;
  readonly recordsQuarantined: number;
  readonly recordsRejected: number;
  readonly failureCategory?: string | null;
  readonly failureDetail?: string | null;
}

export interface StationReconciliationUpdate {
  readonly stationId: string;
  readonly expectedProvider: string;
  readonly reconcilingSourceType: ProviderSourceType;
  readonly status: StationStatus;
  readonly reconciliationState: StationReconciliationState;
  readonly missedScanCount: number;
  readonly lastSeenInScanAt: Date | null;
  readonly missingSince: Date | null;
  readonly softDeactivatedAt: Date | null;
  readonly restoredFromSoftDeactivation?: boolean;
}

export interface QuarantineBatchResult {
  readonly count: number;
}

/** Normalizes optional scan failure text: undefined/null/empty/whitespace become null. */
export function normalizeScanFailureText(
  value: string | null | undefined,
  maxLength?: number,
): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return maxLength !== undefined ? trimmed.slice(0, maxLength) : trimmed;
}

/**
 * Normalizes optional nullable UUID parameters (`undefined`, `null`, `''`, and whitespace -> `null`).
 * Non-empty trimmed strings (including malformed UUIDs) pass through unchanged so DB/validation failures stay loud.
 */
export function normalizeNullableUuidParam(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export interface QuarantineUpsertSqlParams {
  readonly id: string;
  readonly scanId?: string | null;
  readonly dedupKey: string;
  readonly provider: string;
  readonly sourceType: ProviderSourceType;
  readonly sourceProviderId: string | null;
  readonly providerStationId: string | null;
  readonly rawName: string | null;
  readonly rawLatitude: number | null;
  readonly rawLongitude: number | null;
  readonly reason: QuarantineReasonCode;
  readonly reasonDetail: string;
  readonly conflictingStationId?: string | null;
  readonly batchCount: number;
  readonly detectedAtIso: string;
  readonly lastSeenAtIso: string;
  readonly rawPayloadHash: string | null;
  readonly initialSnapshotJson: string | null;
  readonly mergePatchJson: string;
}

/**
 * Parameterized PostgreSQL upsert targeting partial unique index
 * `station_quarantine_records_open_dedup_key_idx` (`ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`).
 * Never touches resolved/superseded rows or relies on MVCC system columns.
 */
export function buildQuarantineUpsertSql(params: QuarantineUpsertSqlParams): Prisma.Sql {
  const scanId = normalizeNullableUuidParam(params.scanId);
  const conflictingStationId = normalizeNullableUuidParam(params.conflictingStationId);

  return Prisma.sql`
    INSERT INTO "station_quarantine_records" (
      "id",
      "scan_id",
      "last_scan_id",
      "dedup_key",
      "provider",
      "source_type",
      "source_provider_id",
      "provider_station_id",
      "raw_name",
      "raw_latitude",
      "raw_longitude",
      "reason",
      "reason_detail",
      "conflicting_station_id",
      "resolution_state",
      "occurrence_count",
      "detected_at",
      "last_seen_at",
      "resolved_at",
      "raw_payload_hash",
      "raw_snapshot"
    )
    VALUES (
      ${params.id}::uuid,
      ${scanId}::uuid,
      ${scanId}::uuid,
      ${params.dedupKey},
      ${params.provider},
      ${params.sourceType}::"ProviderSourceType",
      ${params.sourceProviderId},
      ${params.providerStationId},
      ${params.rawName},
      ${params.rawLatitude}::double precision,
      ${params.rawLongitude}::double precision,
      ${params.reason}::"QuarantineReason",
      ${params.reasonDetail},
      ${conflictingStationId}::uuid,
      'PENDING_REVIEW'::"QuarantineResolutionState",
      ${params.batchCount}::integer,
      ${params.detectedAtIso}::timestamptz,
      ${params.lastSeenAtIso}::timestamptz,
      NULL::timestamptz,
      ${params.rawPayloadHash},
      ${params.initialSnapshotJson}::jsonb
    )
    ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'
    DO UPDATE SET
      "last_scan_id" = EXCLUDED."last_scan_id",
      "last_seen_at" = GREATEST("station_quarantine_records"."last_seen_at", EXCLUDED."last_seen_at"),
      "occurrence_count" = "station_quarantine_records"."occurrence_count" + EXCLUDED."occurrence_count",
      "raw_name" = COALESCE(EXCLUDED."raw_name", "station_quarantine_records"."raw_name"),
      "raw_latitude" = COALESCE(EXCLUDED."raw_latitude", "station_quarantine_records"."raw_latitude"),
      "raw_longitude" = COALESCE(EXCLUDED."raw_longitude", "station_quarantine_records"."raw_longitude"),
      "reason_detail" = EXCLUDED."reason_detail",
      "raw_payload_hash" = COALESCE(EXCLUDED."raw_payload_hash", "station_quarantine_records"."raw_payload_hash"),
      "raw_snapshot" = CASE
        WHEN "station_quarantine_records"."raw_snapshot" IS NOT NULL
             AND jsonb_typeof("station_quarantine_records"."raw_snapshot") = 'object'
          THEN "station_quarantine_records"."raw_snapshot" || ${params.mergePatchJson}::jsonb
        ELSE ${params.mergePatchJson}::jsonb
      END
  `;
}

/** Derives conservative domain completeness evidence directly from a persisted `ProviderSyncScan` record. */
export function toScanCompletenessEvidence(scan: {
  readonly scanKind: ProviderScanKind;
  readonly outcome: ProviderScanOutcome;
  readonly isComplete: boolean;
  readonly startedFromBeginning: boolean;
  readonly cursorIn: string | null;
  readonly reachedEnd: boolean;
  readonly pagesFetched: number;
  readonly pagesFailed: number;
  readonly failureCategory: string | null;
  readonly failureDetail: string | null;
  readonly completedAt: Date | null;
}): ScanCompletenessEvidence {
  const failureCategory = normalizeScanFailureText(scan.failureCategory);
  const failureDetail = normalizeScanFailureText(scan.failureDetail);
  const processingFailed = failureCategory !== null || failureDetail !== null;
  const hasError = processingFailed || scan.pagesFailed > 0;
  return {
    scanKind: scan.scanKind,
    outcome: scan.outcome,
    isComplete: scan.isComplete,
    startedFromBeginning: scan.startedFromBeginning,
    cursorIn: scan.cursorIn,
    reachedEnd: scan.reachedEnd,
    allPagesSucceeded: scan.pagesFetched > 0 && !hasError && scan.outcome === ProviderScanOutcomeEnum.COMPLETED,
    pagesFetched: scan.pagesFetched,
    pagesFailed: scan.pagesFailed,
    processingFailed,
    scanCompletedAt: scan.completedAt,
  };
}

/**
 * Persistence boundary for provider sync scan audits, idempotent quarantine tracking, and
 * conservative protected station reconciliation (Slice 2.5.27B / 2.5.28C). Never performs physical deletes.
 */
export class ProviderSyncRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async findDirectoryCursor(provider: string): Promise<string | null> {
    const scan = await this.db.providerSyncScan.findFirst({
      where: { provider, scanKind: 'BOUNDED_SAMPLE', outcome: 'COMPLETED', completedAt: { not: null } },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      select: { cursorOut: true },
    });
    return scan?.cursorOut ?? null;
  }

  /** A static directory import never writes availability observations or local capacity. */
  persistDirectoryStation(record: NormalizedStationRecord, signal: AbortSignal): Promise<
    'CREATED' | 'UPDATED' | 'SKIPPED' | IncomingQuarantineItem
  > {
    const identity = { provider: record.provider, providerStationId: record.providerStationId };
    return this.db.$transaction(async (tx) => {
      signal.throwIfAborted();
      const found = await tx.chargingStation.findUnique({ where: { provider_providerStationId: identity } });
      if (found) {
        await tx.$queryRaw`SELECT id FROM charging_stations WHERE id = ${found.id}::uuid FOR UPDATE`;
      }
      const existing = found && await tx.chargingStation.findUnique({ where: { id: found.id } });
      const nearby = existing ? [] : await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM charging_stations
        WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${record.longitude}, ${record.latitude}), 4326)::geography,
          ${SPATIAL_REVIEW_RADIUS_METERS})
        ORDER BY location <-> ST_SetSRID(ST_MakePoint(${record.longitude}, ${record.latitude}), 4326)::geography
        LIMIT 12
      `;
      const candidates = existing ? [existing] : nearby.length > 0
        ? await tx.chargingStation.findMany({ where: { id: { in: nearby.map(({ id }) => id) } } })
        : [];
      const placement = evaluateIncomingStationPlacement(record, candidates.map((station) => ({
        ...station, latitude: Number(station.latitude), longitude: Number(station.longitude),
      })));
      if (placement.action === 'QUARANTINE') return placement.item;

      const fields = {
        ...identity,
        name: record.name.slice(0, 150), networkName: record.networkName.slice(0, 100), address: record.address,
        latitude: record.latitude, longitude: record.longitude, maxPowerKw: record.maxPowerKw,
        sourceType: record.sourceType, sourceName: record.sourceName.slice(0, 100), licenseId: record.licenseId,
        sourceUpdatedAt: record.sourceUpdatedAt, fetchedAt: record.fetchedAt,
        expiresAt: new Date(record.fetchedAt.getTime() + 30 * 24 * 60 * 60_000),
      };
      const connectors = record.connectors.map(({ connectorType, powerKw, quantity }) => ({
        connectorType, powerKw, quantity, sourceType: fields.sourceType, sourceName: fields.sourceName,
        fetchedAt: fields.fetchedAt, sourceUpdatedAt: fields.sourceUpdatedAt,
      }));

      signal.throwIfAborted();
      if (placement.action === 'CREATE') {
        await tx.chargingStation.create({ data: {
          ...fields, bookingCapability: 'NONE', lastSeenInScanAt: record.fetchedAt,
          connectors: { create: connectors },
        } });
        return 'CREATED';
      }
      if (!existing || existing.id !== placement.targetStationId) return 'SKIPPED';
      if (existing.fetchedAt > record.fetchedAt || (existing.sourceUpdatedAt &&
          (!record.sourceUpdatedAt || existing.sourceUpdatedAt > record.sourceUpdatedAt))) return 'SKIPPED';

      const decision = evaluateStationReconciliation(existing, {
        observedInScan: true, reconcilingSourceType: record.sourceType,
        scan: { scanKind: 'BOUNDED_SAMPLE', scanCompletedAt: record.fetchedAt },
      });
      if (decision.blockedByProtection) return 'SKIPPED';
      const currentConnectors = await tx.stationConnector.findMany({ where: { stationId: existing.id, sourceType: record.sourceType },
        select: { connectorType: true, powerKw: true, quantity: true } });
      const signature = (rows: readonly { connectorType: string; powerKw: { toString(): string } | null; quantity: number | null }[]) =>
        rows.map(({ connectorType, powerKw, quantity }) => `${connectorType}:${powerKw ?? ''}:${quantity ?? ''}`).sort().join('|');
      const connectorsChanged = signature(currentConnectors) !== signature(connectors);

      await tx.chargingStation.update({ where: { id: existing.id }, data: {
        ...fields,
        // A static observation cannot revive a station or alter an operator's state.
        ...(decision.restoredFromSoftDeactivation ? {} : {
          reconciliationState: decision.nextReconciliationState, missedScanCount: decision.nextMissedScanCount,
          missingSince: decision.nextMissingSince, softDeactivatedAt: decision.nextSoftDeactivatedAt,
        }),
        lastSeenInScanAt: decision.nextLastSeenInScanAt,
        ...(connectorsChanged ? { connectors: { deleteMany: { sourceType: record.sourceType }, create: connectors } } : {}),
      } });
      return 'UPDATED';
    }, { isolationLevel: 'ReadCommitted', maxWait: 2_000, timeout: 5_000 });
  }

  createScan(input: StartScanInput) {
    const cleanCursor = input.cursorIn ?? null;
    const startedFromBeginning =
      input.scanKind === ProviderScanKindEnum.FULL_SNAPSHOT &&
      (cleanCursor === null || cleanCursor === '' || cleanCursor === '0');

    return this.db.providerSyncScan.create({
      data: {
        provider: input.provider,
        sourceType: input.sourceType,
        scanKind: input.scanKind,
        startedFromBeginning,
        reachedEnd: false,
        cursorIn: cleanCursor,
        outcome: ProviderScanOutcomeEnum.INTERRUPTED,
        isComplete: false,
        pagesFetched: 0,
        pagesFailed: 0,
      },
    });
  }

  finishScan(input: FinishScanInput) {
    const cursorClean = input.cursorIn === undefined || input.cursorIn === null || input.cursorIn === '' || input.cursorIn === '0';
    const normalizedFailureCategory = normalizeScanFailureText(input.failureCategory, 64);
    const normalizedFailureDetail = normalizeScanFailureText(input.failureDetail, 500);
    const validFailureCategory = normalizedFailureCategory ?? (input.hasProcessingError ? 'PROCESSING_ERROR' : null);
    const hasInvalidPageCounts =
      !Number.isInteger(input.pagesFetched) ||
      input.pagesFetched < 0 ||
      !Number.isInteger(input.pagesFailed) ||
      input.pagesFailed < 0;
    const hasFailure =
      validFailureCategory !== null ||
      normalizedFailureDetail !== null ||
      Boolean(input.hasProcessingError) ||
      input.pagesFailed > 0 ||
      hasInvalidPageCounts;

    let effectiveOutcome: ProviderScanOutcome = input.outcome;
    if (effectiveOutcome === ProviderScanOutcomeEnum.COMPLETED && hasFailure) {
      effectiveOutcome = ProviderScanOutcomeEnum.PARTIAL;
    } else if (
      effectiveOutcome === ProviderScanOutcomeEnum.COMPLETED &&
      input.scanKind === ProviderScanKindEnum.FULL_SNAPSHOT &&
      (!input.reachedEnd || !input.startedFromBeginning || !cursorClean)
    ) {
      effectiveOutcome = ProviderScanOutcomeEnum.INCOMPLETE_PAGINATION;
    }

    const startInvariantOk =
      input.scanKind === ProviderScanKindEnum.INCREMENTAL_DELTA ||
      (input.scanKind === ProviderScanKindEnum.FULL_SNAPSHOT && input.startedFromBeginning && cursorClean);

    const validComplete =
      input.scanKind !== ProviderScanKindEnum.BOUNDED_SAMPLE &&
      input.isComplete === true &&
      effectiveOutcome === ProviderScanOutcomeEnum.COMPLETED &&
      input.reachedEnd === true &&
      Number.isInteger(input.pagesFetched) &&
      input.pagesFetched > 0 &&
      Number.isInteger(input.pagesFailed) &&
      input.pagesFailed === 0 &&
      !hasFailure &&
      startInvariantOk &&
      Number.isFinite(input.completedAt.getTime());

    const cleanNonNegativeInt = (val: number): number =>
      Number.isInteger(val) && val >= 0 ? val : 0;

    return this.db.providerSyncScan.update({
      where: { id: input.scanId },
      data: {
        startedFromBeginning: input.startedFromBeginning,
        reachedEnd: input.reachedEnd,
        outcome: effectiveOutcome,
        isComplete: validComplete,
        completedAt: input.completedAt,
        cursorOut: input.cursorOut ?? null,
        sourceWatermark: input.sourceWatermark ?? null,
        pagesFetched: cleanNonNegativeInt(input.pagesFetched),
        pagesFailed: cleanNonNegativeInt(input.pagesFailed),
        recordsObserved: cleanNonNegativeInt(input.recordsObserved),
        recordsCreated: cleanNonNegativeInt(input.recordsCreated),
        recordsUpdated: cleanNonNegativeInt(input.recordsUpdated),
        recordsQuarantined: cleanNonNegativeInt(input.recordsQuarantined),
        recordsRejected: cleanNonNegativeInt(input.recordsRejected),
        failureCategory: validFailureCategory,
        failureDetail: normalizedFailureDetail,
      },
    });
  }

  /**
   * Records quarantine items atomically and idempotently against partial unique index
   * `station_quarantine_records_open_dedup_key_idx` inside an explicit transaction:
   * - Consolidates duplicate keys inside the batch before issuing writes.
   * - Acquires conflict locks in deterministic `dedupKey` order to avoid cross-worker deadlocks.
   * - Uses PostgreSQL `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW' DO UPDATE`
   *   so concurrent workers cannot hit P2002 races, initial `scanId`/`detectedAt` stay immutable, and
   *   previously resolved/discarded/superseded records are never reopened or mutated.
   */
  async recordQuarantineBatch(
    scanId: string | null | undefined,
    items: readonly IncomingQuarantineItem[],
  ): Promise<QuarantineBatchResult> {
    if (items.length === 0) return { count: 0 };

    const normalizedScanId = normalizeNullableUuidParam(scanId);

    const groupedByKey = new Map<
      string,
      {
        readonly firstItem: IncomingQuarantineItem;
        readonly latestItem: IncomingQuarantineItem;
        readonly batchCount: number;
        readonly minDetectedAt: Date;
        readonly maxDetectedAt: Date;
      }
    >();

    for (const rawItem of items) {
      const dedupKey = computeQuarantineDedupKey(rawItem);
      const prev = groupedByKey.get(dedupKey);
      if (!prev) {
        groupedByKey.set(dedupKey, {
          firstItem: rawItem,
          latestItem: rawItem,
          batchCount: 1,
          minDetectedAt: rawItem.detectedAt,
          maxDetectedAt: rawItem.detectedAt,
        });
      } else {
        const isNewer = rawItem.detectedAt.getTime() >= prev.maxDetectedAt.getTime();
        groupedByKey.set(dedupKey, {
          firstItem: rawItem.detectedAt.getTime() < prev.minDetectedAt.getTime() ? rawItem : prev.firstItem,
          latestItem: isNewer ? rawItem : prev.latestItem,
          batchCount: prev.batchCount + 1,
          minDetectedAt:
            rawItem.detectedAt.getTime() < prev.minDetectedAt.getTime() ? rawItem.detectedAt : prev.minDetectedAt,
          maxDetectedAt: isNewer ? rawItem.detectedAt : prev.maxDetectedAt,
        });
      }
    }

    const sortedEntries = [...groupedByKey.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    return this.db.$transaction(async (tx) => {
      let processedCount = 0;

      for (const [dedupKey, entry] of sortedEntries) {
        const latestObservation =
          entry.latestItem.rawSnapshot && typeof entry.latestItem.rawSnapshot === 'object'
            ? entry.latestItem.rawSnapshot
            : {};
        const initialSnapshot =
          entry.batchCount === 1
            ? entry.firstItem.rawSnapshot
            : mergeQuarantineSnapshot(entry.firstItem.rawSnapshot, entry.latestItem.rawSnapshot, {
                detectedAt: entry.maxDetectedAt,
                rawPayloadHash: entry.latestItem.rawPayloadHash,
                reasonDetail: entry.latestItem.reasonDetail,
              });
        const initialSnapshotJson = initialSnapshot ? JSON.stringify(initialSnapshot) : null;
        const mergePatchJson = JSON.stringify({
          latestDetectedAt: entry.maxDetectedAt.toISOString(),
          latestRawPayloadHash: entry.latestItem.rawPayloadHash,
          latestReasonDetail: entry.latestItem.reasonDetail,
          latestObservation,
        });

        const sql = buildQuarantineUpsertSql({
          id: randomUUID(),
          scanId: normalizedScanId,
          dedupKey,
          provider: entry.latestItem.provider,
          sourceType: entry.latestItem.sourceType,
          sourceProviderId: entry.latestItem.sourceProviderId,
          providerStationId: entry.latestItem.providerStationId,
          rawName: entry.latestItem.rawName,
          rawLatitude:
            entry.latestItem.rawLatitude !== null && Number.isFinite(entry.latestItem.rawLatitude)
              ? entry.latestItem.rawLatitude
              : null,
          rawLongitude:
            entry.latestItem.rawLongitude !== null && Number.isFinite(entry.latestItem.rawLongitude)
              ? entry.latestItem.rawLongitude
              : null,
          reason: entry.latestItem.reason,
          reasonDetail: entry.latestItem.reasonDetail,
          conflictingStationId: normalizeNullableUuidParam(entry.latestItem.conflictingStationId),
          batchCount: entry.batchCount,
          detectedAtIso: entry.minDetectedAt.toISOString(),
          lastSeenAtIso: entry.maxDetectedAt.toISOString(),
          rawPayloadHash: entry.latestItem.rawPayloadHash,
          initialSnapshotJson,
          mergePatchJson,
        });

        const affectedRows = await tx.$executeRaw(sql);
        if (!Number.isInteger(affectedRows) || affectedRows !== 1) {
          throw new Error('Unexpected affected-row count returned by atomic quarantine upsert');
        }

        processedCount += affectedRows;
      }

      return { count: processedCount };
    });
  }

  /**
   * Loads only unprotected stations owned by `provider` eligible for external reconciliation.
   * Excludes admin-owned, manual (`null, null` or `MANUAL_VERIFIED`), trusted-verified (`lastVerifiedAt != null`),
   * higher-trust source records, and manually maintained `OFFLINE` stations at the query boundary.
   */
  findStationsForProviderReconciliation(provider: string, reconcilingSourceType: ProviderSourceType) {
    const eligibleSources = getReconcilableSourceTypes(reconcilingSourceType);
    return this.db.chargingStation.findMany({
      where: {
        provider,
        providerStationId: { not: null },
        adminUserId: null,
        lastVerifiedAt: null,
        sourceType: { in: eligibleSources },
        NOT: {
          AND: [{ status: 'OFFLINE' }, { reconciliationState: { not: 'SOFT_DEACTIVATED' } }],
        },
      },
      select: {
        id: true,
        provider: true,
        providerStationId: true,
        adminUserId: true,
        sourceType: true,
        status: true,
        reconciliationState: true,
        missedScanCount: true,
        lastSeenInScanAt: true,
        missingSince: true,
        softDeactivatedAt: true,
        lastVerifiedAt: true,
        latitude: true,
        longitude: true,
        name: true,
      },
    });
  }

  /**
   * Applies a reconciliation state change conditionally on non-protected DB predicates so stale
   * in-memory reads or concurrent admin/manual edits can never be overwritten.
   */
  applyReconciliationUpdate(update: StationReconciliationUpdate) {
    const eligibleSources = getReconcilableSourceTypes(update.reconcilingSourceType);
    return this.db.chargingStation.updateMany({
      where: {
        id: update.stationId,
        provider: update.expectedProvider,
        providerStationId: { not: null },
        adminUserId: null,
        lastVerifiedAt: null,
        sourceType: { in: eligibleSources },
        ...(update.restoredFromSoftDeactivation
          ? { status: 'OFFLINE', reconciliationState: 'SOFT_DEACTIVATED' }
          : {
              NOT: {
                AND: [{ status: 'OFFLINE' }, { reconciliationState: { not: 'SOFT_DEACTIVATED' } }],
              },
            }),
      },
      data: {
        status: update.status,
        reconciliationState: update.reconciliationState,
        missedScanCount: update.missedScanCount,
        lastSeenInScanAt: update.lastSeenInScanAt,
        missingSince: update.missingSince,
        softDeactivatedAt: update.softDeactivatedAt,
      },
    });
  }
}

export const providerSyncRepository = new ProviderSyncRepository();
