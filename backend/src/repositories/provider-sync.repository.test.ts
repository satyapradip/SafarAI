import { describe, it, expect, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import {
  buildQuarantineUpsertSql,
  normalizeNullableUuidParam,
  normalizeScanFailureText,
  ProviderSyncRepository,
  toScanCompletenessEvidence,
} from './provider-sync.repository.js';
import {
  isScanEligibleForMissingReconciliation,
  ProviderScanKindEnum,
  ProviderScanOutcomeEnum,
} from '../domain/charging/reconciliation.js';
import { QuarantineReasonEnum, type IncomingQuarantineItem } from '../providers/charging/charging-provider.js';
import { computeQuarantineDedupKey } from '../domain/charging/quarantine.js';

type SqlLike = { values: unknown[]; sql?: string; strings?: string[] };
const sqlText = (q: SqlLike) => q.sql ?? q.strings?.join('?') ?? '';

interface SimQuarantineRow {
  id: string;
  scanId: string | null;
  lastScanId: string | null;
  dedupKey: string;
  provider: string;
  sourceType: string;
  sourceProviderId: string | null;
  providerStationId: string | null;
  rawName: string | null;
  rawLatitude: number | null;
  rawLongitude: number | null;
  reason: string;
  reasonDetail: string;
  conflictingStationId: string | null;
  resolutionState: 'PENDING_REVIEW' | 'RESOLVED_MERGED' | 'RESOLVED_NEW_STATION' | 'REJECTED_DISCARDED' | 'SUPERSEDED';
  occurrenceCount: number;
  detectedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  rawPayloadHash: string | null;
  rawSnapshot: Record<string, unknown> | null;
}

/**
 * [SIMULATED] In-memory partial-unique-index state machine mimicking PostgreSQL's
 * `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`.
 * Does NOT substitute for live PostgreSQL 16 concurrency validation (deferred to other PC).
 */
function createSimulatedQuarantineDb() {
  const rows: SimQuarantineRow[] = [];
  const capturedSql: SqlLike[] = [];
  let lockChain = Promise.resolve();

  const applyUpsert = async (sqlObj: SqlLike): Promise<number> => {
    capturedSql.push(sqlObj);
    const v = sqlObj.values;
    // Matches buildQuarantineUpsertSql parameter order cleanly:
    // 0:id, 1:scanId, 2:scanId(last), 3:dedupKey, 4:provider, 5:sourceType, 6:sourceProviderId,
    // 7:providerStationId, 8:rawName, 9:rawLatitude, 10:rawLongitude, 11:reason, 12:reasonDetail,
    // 13:conflictingStationId, 14:batchCount, 15:detectedAtIso(detected), 16:detectedAtIso(lastSeen),
    // 17:rawPayloadHash, 18:initialSnapshotJson, 19:mergePatchJson
    const [
      id,
      scanId,
      lastScanId,
      dedupKey,
      provider,
      sourceType,
      sourceProviderId,
      providerStationId,
      rawName,
      rawLatitude,
      rawLongitude,
      reason,
      reasonDetail,
      conflictingStationId,
      batchCount,
      detectedAtIso,
      lastSeenAtIso,
      rawPayloadHash,
      initialSnapshotJson,
      mergePatchJson,
    ] = v as [
      string,
      string | null,
      string | null,
      string,
      string,
      string,
      string | null,
      string | null,
      string | null,
      number | null,
      number | null,
      string,
      string,
      string | null,
      number,
      string,
      string,
      string | null,
      string | null,
      string,
    ];

    // Yield microtask to interleave async callers cleanly before serialized conflict lock.
    await Promise.resolve();
    const runLocked = lockChain.then(() => {
      // Partial unique index matches STRICTLY WHERE resolution_state = 'PENDING_REVIEW'
      const openRow = rows.find((r) => r.dedupKey === dedupKey && r.resolutionState === 'PENDING_REVIEW');
      if (openRow) {
        openRow.lastScanId = lastScanId;
        openRow.lastSeenAt =
          Date.parse(lastSeenAtIso) >= Date.parse(openRow.lastSeenAt) ? lastSeenAtIso : openRow.lastSeenAt;
        openRow.occurrenceCount += batchCount;
        openRow.rawName = rawName ?? openRow.rawName;
        openRow.rawLatitude = rawLatitude ?? openRow.rawLatitude;
        openRow.rawLongitude = rawLongitude ?? openRow.rawLongitude;
        openRow.reasonDetail = reasonDetail;
        openRow.rawPayloadHash = rawPayloadHash ?? openRow.rawPayloadHash;
        const patch = JSON.parse(mergePatchJson) as Record<string, unknown>;
        openRow.rawSnapshot =
          openRow.rawSnapshot && typeof openRow.rawSnapshot === 'object'
            ? { ...openRow.rawSnapshot, ...patch }
            : patch;
      } else {
        rows.push({
          id,
          scanId,
          lastScanId,
          dedupKey,
          provider,
          sourceType,
          sourceProviderId,
          providerStationId,
          rawName,
          rawLatitude,
          rawLongitude,
          reason,
          reasonDetail,
          conflictingStationId,
          resolutionState: 'PENDING_REVIEW',
          occurrenceCount: batchCount,
          detectedAt: detectedAtIso,
          lastSeenAt: lastSeenAtIso,
          resolvedAt: null,
          rawPayloadHash,
          rawSnapshot: initialSnapshotJson ? (JSON.parse(initialSnapshotJson) as Record<string, unknown>) : null,
        });
      }
    });
    lockChain = runLocked;
    await runLocked;
    return 1;
  };

  const transactionFn = vi.fn(
    async <T>(fn: (tx: { $executeRaw: (q: SqlLike) => Promise<number> }) => Promise<T>) => {
      return fn({ $executeRaw: applyUpsert });
    },
  );
  const db = {
    $transaction: transactionFn,
  } as unknown as PrismaClient;

  return {
    db,
    transactionFn,
    rows,
    capturedSql,
    resolveRow(id: string, state: Exclude<SimQuarantineRow['resolutionState'], 'PENDING_REVIEW'>, atIso: string) {
      const target = rows.find((r) => r.id === id);
      if (!target) throw new Error(`missing row ${id}`);
      target.resolutionState = state;
      target.resolvedAt = atIso;
    },
  };
}

function makeQuarantineItem(overrides: Partial<IncomingQuarantineItem> = {}): IncomingQuarantineItem {
  return {
    provider: 'open_charge_map',
    sourceType: 'OPEN_CHARGE_MAP',
    sourceProviderId: '1',
    providerStationId: '502267',
    rawName: 'MobiLane Blr',
    rawLatitude: 23.031837,
    rawLongitude: 72.511272,
    reason: QuarantineReasonEnum.SUSPECTED_COORDINATE_COLLISION,
    reasonDetail: 'Cross-city coordinate conflict',
    conflictingStationId: null,
    detectedAt: new Date('2026-11-26T17:10:00Z'),
    rawPayloadHash: 'hash-a',
    rawSnapshot: { providerStationId: '502267', town: 'Bengaluru' },
    ...overrides,
  };
}

describe('ProviderSyncRepository — scan completeness & protection boundaries (Objectives A & C)', () => {
  it('only sets startedFromBeginning=true for FULL_SNAPSHOT starting at initial cursor', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'scan-1' });
    const repo = new ProviderSyncRepository({ providerSyncScan: { create } } as unknown as PrismaClient);

    await repo.createScan({ provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', scanKind: 'FULL_SNAPSHOT' });
    await repo.createScan({ provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', scanKind: 'FULL_SNAPSHOT', cursorIn: '103604' });
    await repo.createScan({ provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', scanKind: 'INCREMENTAL_DELTA', cursorIn: '0' });
    await repo.createScan({ provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', scanKind: 'BOUNDED_SAMPLE' });

    expect(create.mock.calls[0][0].data.startedFromBeginning).toBe(true);
    expect(create.mock.calls[1][0].data.startedFromBeginning).toBe(false);
    expect(create.mock.calls[2][0].data.startedFromBeginning).toBe(false);
    expect(create.mock.calls[3][0].data.startedFromBeginning).toBe(false);
  });

  it('refuses isComplete=true and downgrades outcome when FULL_SNAPSHOT has failed pages, processing errors, or non-start cursor', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'scan-1' });
    const repo = new ProviderSyncRepository({ providerSyncScan: { update } } as unknown as PrismaClient);

    // 1. Earlier page failed even though caller passed COMPLETED + isComplete=true + reachedEnd=true
    await repo.finishScan({
      scanId: 'scan-1',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 5,
      pagesFailed: 1,
      recordsObserved: 200,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
    });
    expect(update.mock.calls[0][0].data.isComplete).toBe(false);
    expect(update.mock.calls[0][0].data.outcome).toBe('PARTIAL');

    // 2. BOUNDED_SAMPLE never gets isComplete=true
    await repo.finishScan({
      scanId: 'scan-1',
      scanKind: 'BOUNDED_SAMPLE',
      startedFromBeginning: false,
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 1,
      pagesFailed: 0,
      recordsObserved: 5,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
    });
    expect(update.mock.calls[1][0].data.isComplete).toBe(false);

    // 3. Valid FULL_SNAPSHOT stores full evidence compatible with isScanEligibleForMissingReconciliation
    await repo.finishScan({
      scanId: 'scan-1',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 10,
      pagesFailed: 0,
      recordsObserved: 1000,
      recordsCreated: 10,
      recordsUpdated: 5,
      recordsQuarantined: 2,
      recordsRejected: 0,
    });
    expect(update.mock.calls[2][0].data.isComplete).toBe(true);
    expect(update.mock.calls[2][0].data.outcome).toBe('COMPLETED');

    const evidence = toScanCompletenessEvidence({
      scanKind: ProviderScanKindEnum.FULL_SNAPSHOT,
      outcome: ProviderScanOutcomeEnum.COMPLETED,
      isComplete: true,
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      pagesFetched: 10,
      pagesFailed: 0,
      failureCategory: null,
      failureDetail: null,
      completedAt: new Date('2026-11-26T17:15:00Z'),
    });
    expect(isScanEligibleForMissingReconciliation(evidence)).toBe(true);
  });

  it('excludes admin-owned, verified, higher-trust, and manual OFFLINE rows in repository query and conditional update', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const repo = new ProviderSyncRepository({
      chargingStation: { findMany, updateMany },
    } as unknown as PrismaClient);

    await repo.findStationsForProviderReconciliation('open_charge_map', 'OPEN_CHARGE_MAP');
    const findWhere = findMany.mock.calls[0][0].where;
    expect(findWhere.adminUserId).toBeNull();
    expect(findWhere.lastVerifiedAt).toBeNull();
    expect(findWhere.sourceType.in).toEqual(['OPEN_CHARGE_MAP', 'USER_REPORTED']);
    expect(findWhere.NOT).toEqual({
      AND: [{ status: 'OFFLINE' }, { reconciliationState: { not: 'SOFT_DEACTIVATED' } }],
    });

    await repo.applyReconciliationUpdate({
      stationId: 'st-1',
      expectedProvider: 'open_charge_map',
      reconcilingSourceType: 'OPEN_CHARGE_MAP',
      status: 'ACTIVE',
      reconciliationState: 'MISSING_GRACE',
      missedScanCount: 1,
      lastSeenInScanAt: null,
      missingSince: new Date('2026-11-26T17:00:00Z'),
      softDeactivatedAt: null,
    });
    const updWhere = updateMany.mock.calls[0][0].where;
    expect(updWhere.adminUserId).toBeNull();
    expect(updWhere.lastVerifiedAt).toBeNull();
    expect(updWhere.sourceType.in).toEqual(['OPEN_CHARGE_MAP', 'USER_REPORTED']);
  });
});

describe('ProviderSyncRepository — failureCategory normalization & completion parity (Phase D)', () => {
  it('normalizes undefined, null, empty, and whitespace failureCategory/failureDetail consistently', () => {
    expect(normalizeScanFailureText(undefined)).toBeNull();
    expect(normalizeScanFailureText(null)).toBeNull();
    expect(normalizeScanFailureText('')).toBeNull();
    expect(normalizeScanFailureText('   \t  ')).toBeNull();
    expect(normalizeScanFailureText('  UPSTREAM_TIMEOUT  ')).toBe('UPSTREAM_TIMEOUT');
    expect(normalizeScanFailureText('  abcdef  ', 4)).toBe('abcd');
  });

  it.each<[string, string | null | undefined, string | null | undefined]>([
    ['undefined', undefined, undefined],
    ['null', null, null],
    ['empty string', '', ''],
    ['whitespace only', '   ', '  \n\t  '],
  ])('treats %s failureCategory/failureDetail as null and marks valid FULL_SNAPSHOT complete & eligible', async (_label, failureCategory, failureDetail) => {
    const update = vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: 'scan-1',
      scanKind: ProviderScanKindEnum.FULL_SNAPSHOT,
      startedFromBeginning: true,
      cursorIn: '0',
      ...args.data,
    }));
    const repo = new ProviderSyncRepository({ providerSyncScan: { update } } as unknown as PrismaClient);

    const persisted = await repo.finishScan({
      scanId: 'scan-1',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 8,
      pagesFailed: 0,
      recordsObserved: 500,
      recordsCreated: 5,
      recordsUpdated: 10,
      recordsQuarantined: 0,
      recordsRejected: 0,
      failureCategory,
      failureDetail,
    });

    const written = update.mock.calls[0][0].data;
    expect(written.failureCategory).toBeNull();
    expect(written.failureDetail).toBeNull();
    expect(written.outcome).toBe('COMPLETED');
    expect(written.isComplete).toBe(true);

    const evidence = toScanCompletenessEvidence(persisted as never);
    expect(evidence.processingFailed).toBe(false);
    expect(evidence.allPagesSucceeded).toBe(true);
    expect(isScanEligibleForMissingReconciliation(evidence)).toBe(true);
  });

  it('downgrades scan with meaningful failureCategory, explicit FAILED outcome, or partial pages and blocks reconciliation', async () => {
    const update = vi.fn().mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: 'scan-err',
      scanKind: ProviderScanKindEnum.FULL_SNAPSHOT,
      startedFromBeginning: true,
      cursorIn: '0',
      ...args.data,
    }));
    const repo = new ProviderSyncRepository({ providerSyncScan: { update } } as unknown as PrismaClient);

    // 1. Trimmed non-empty failureCategory on COMPLETED call -> PARTIAL + isComplete=false
    const withCategory = await repo.finishScan({
      scanId: 'scan-err',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 4,
      pagesFailed: 0,
      recordsObserved: 100,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
      failureCategory: '  RATE_LIMITED  ',
      failureDetail: '  HTTP 429 on page 4  ',
    });
    expect(update.mock.calls[0][0].data).toMatchObject({
      failureCategory: 'RATE_LIMITED',
      failureDetail: 'HTTP 429 on page 4',
      outcome: 'PARTIAL',
      isComplete: false,
    });
    expect(isScanEligibleForMissingReconciliation(toScanCompletenessEvidence(withCategory as never))).toBe(false);

    // 2. Empty string failureCategory alongside hasProcessingError=true still marks PROCESSING_ERROR
    await repo.finishScan({
      scanId: 'scan-err',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 4,
      pagesFailed: 0,
      hasProcessingError: true,
      recordsObserved: 100,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
      failureCategory: '   ',
    });
    expect(update.mock.calls[1][0].data).toMatchObject({
      failureCategory: 'PROCESSING_ERROR',
      outcome: 'PARTIAL',
      isComplete: false,
    });

    // 3. Explicit FAILED scan stays non-complete and reconciliation-ineligible
    const failed = await repo.finishScan({
      scanId: 'scan-err',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: false,
      outcome: 'FAILED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 2,
      pagesFailed: 1,
      recordsObserved: 50,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
      failureCategory: 'NETWORK',
    });
    expect(update.mock.calls[2][0].data).toMatchObject({
      outcome: 'FAILED',
      isComplete: false,
      failureCategory: 'NETWORK',
    });
    expect(isScanEligibleForMissingReconciliation(toScanCompletenessEvidence(failed as never))).toBe(false);

    // 4. Direct evidence normalization agrees on whitespace vs valid category
    expect(
      toScanCompletenessEvidence({
        scanKind: 'FULL_SNAPSHOT',
        outcome: 'COMPLETED',
        isComplete: true,
        startedFromBeginning: true,
        cursorIn: '0',
        reachedEnd: true,
        pagesFetched: 5,
        pagesFailed: 0,
        failureCategory: '   ',
        failureDetail: '',
        completedAt: new Date('2026-11-26T17:15:00Z'),
      }).processingFailed,
    ).toBe(false);

    // 5. Successful INCREMENTAL_DELTA (isComplete=true allowed by DB) still cannot reconcile missing stations
    const delta = await repo.finishScan({
      scanId: 'scan-delta',
      scanKind: 'INCREMENTAL_DELTA',
      startedFromBeginning: false,
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('2026-11-26T17:15:00Z'),
      pagesFetched: 3,
      pagesFailed: 0,
      recordsObserved: 25,
      recordsCreated: 2,
      recordsUpdated: 3,
      recordsQuarantined: 0,
      recordsRejected: 0,
      failureCategory: '  ',
      failureDetail: '  ',
    });
    expect(update.mock.calls[3][0].data).toMatchObject({ outcome: 'COMPLETED', isComplete: true });
    expect(isScanEligibleForMissingReconciliation(toScanCompletenessEvidence(delta as never))).toBe(false);

    // 6. Invalid timestamp or fractional/non-finite page counts fail closed (isComplete=false)
    const badPageCount = await repo.finishScan({
      scanId: 'scan-bad-pages',
      scanKind: 'FULL_SNAPSHOT',
      startedFromBeginning: true,
      cursorIn: '0',
      reachedEnd: true,
      outcome: 'COMPLETED',
      isComplete: true,
      completedAt: new Date('invalid'),
      pagesFetched: 1.5,
      pagesFailed: 0,
      recordsObserved: 10,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsQuarantined: 0,
      recordsRejected: 0,
    });
    expect(update.mock.calls[4][0].data).toMatchObject({ outcome: 'PARTIAL', isComplete: false, pagesFetched: 0 });
    expect(isScanEligibleForMissingReconciliation(toScanCompletenessEvidence(badPageCount as never))).toBe(false);
  });
});

describe('ProviderSyncRepository — atomic quarantine batch recording (Phase C)', () => {
  it('builds parameterized SQL targeting the exact partial unique index without string concatenation', () => {
    const query = buildQuarantineUpsertSql({
      id: '11111111-1111-1111-1111-111111111111',
      scanId: '22222222-2222-2222-2222-222222222222',
      dedupKey: 'deadbeef',
      provider: 'open_charge_map',
      sourceType: 'OPEN_CHARGE_MAP',
      sourceProviderId: '1',
      providerStationId: '502267',
      rawName: "Unsafe'; DROP TABLE charging_stations; --",
      rawLatitude: 23.03,
      rawLongitude: 72.51,
      reason: 'SUSPECTED_COORDINATE_COLLISION',
      reasonDetail: 'Collision detail',
      conflictingStationId: null,
      batchCount: 2,
      detectedAtIso: '2026-11-26T17:00:00.000Z',
      lastSeenAtIso: '2026-11-26T17:10:00.000Z',
      rawPayloadHash: 'hash-a',
      initialSnapshotJson: '{"town":"Bengaluru"}',
      mergePatchJson: '{"latestRawPayloadHash":"hash-a"}',
    }) as unknown as SqlLike;

    const text = sqlText(query);
    expect(text).toContain('ON CONFLICT ("dedup_key") WHERE "resolution_state" = \'PENDING_REVIEW\'');
    expect(text).toContain('DO UPDATE SET');
    expect(text).not.toMatch(/\bxmax\b/i);
    expect(text).not.toMatch(/\bRETURNING\b/i);
    expect(text).not.toContain('DROP TABLE');
    expect(query.values).toContain("Unsafe'; DROP TABLE charging_stations; --");
  });

  it('returns count=0 without starting a transaction for an empty batch', async () => {
    const sim = createSimulatedQuarantineDb();
    const repo = new ProviderSyncRepository(sim.db);

    const res = await repo.recordQuarantineBatch('scan-empty', []);
    expect(res).toEqual({ count: 0 });
    expect(sim.transactionFn).not.toHaveBeenCalled();
    expect(sim.capturedSql).toHaveLength(0);
  });

  it('[SIMULATED] creates initial PENDING_REVIEW row and merges repeated events while keeping initial scanId & detectedAt', async () => {
    const sim = createSimulatedQuarantineDb();
    const repo = new ProviderSyncRepository(sim.db);

    const first = makeQuarantineItem({
      detectedAt: new Date('2026-11-26T17:00:00Z'),
      rawPayloadHash: 'hash-scan-1',
      rawSnapshot: { initialNote: 'seen in scan 1', town: 'Bengaluru' },
    });
    const r1 = await repo.recordQuarantineBatch('scan-1', [first]);
    expect(r1).toEqual({ count: 1 });
    expect(sim.rows).toHaveLength(1);
    expect(sim.rows[0].dedupKey).toBe(computeQuarantineDedupKey(first));
    expect(sim.rows[0]).toMatchObject({
      scanId: 'scan-1',
      lastScanId: 'scan-1',
      resolutionState: 'PENDING_REVIEW',
      resolvedAt: null,
      occurrenceCount: 1,
      detectedAt: '2026-11-26T17:00:00.000Z',
      lastSeenAt: '2026-11-26T17:00:00.000Z',
      rawSnapshot: { initialNote: 'seen in scan 1', town: 'Bengaluru' },
    });

    const repeat = makeQuarantineItem({
      detectedAt: new Date('2026-11-26T17:20:00Z'),
      rawPayloadHash: 'hash-scan-2',
      reasonDetail: 'Cross-city coordinate conflict persisted',
      rawSnapshot: { providerStationId: '502267', town: 'Bengaluru', extra: 'latest' },
    });
    const r2 = await repo.recordQuarantineBatch('scan-2', [repeat]);
    expect(r2).toEqual({ count: 1 });
    expect(sim.rows).toHaveLength(1);
    expect(sim.rows[0].dedupKey).toBe(computeQuarantineDedupKey(first));
    expect(sim.rows[0]).toMatchObject({
      scanId: 'scan-1',
      lastScanId: 'scan-2',
      resolutionState: 'PENDING_REVIEW',
      resolvedAt: null,
      occurrenceCount: 2,
      detectedAt: '2026-11-26T17:00:00.000Z',
      lastSeenAt: '2026-11-26T17:20:00.000Z',
    });
    expect(sim.rows[0].rawSnapshot?.initialNote).toBe('seen in scan 1');
    expect(sim.rows[0].rawSnapshot?.latestRawPayloadHash).toBe('hash-scan-2');
    expect(sim.rows[0].rawSnapshot?.latestObservation).toMatchObject({ extra: 'latest' });
  });

  it('[SIMULATED] never reopens or modifies resolved records in any terminal state when matching events arrive', async () => {
    for (const terminalState of [
      'RESOLVED_MERGED',
      'RESOLVED_NEW_STATION',
      'REJECTED_DISCARDED',
      'SUPERSEDED',
    ] as const) {
      const sim = createSimulatedQuarantineDb();
      const repo = new ProviderSyncRepository(sim.db);

      const item = makeQuarantineItem({
        providerStationId: '777',
        reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
        conflictingStationId: 'st-existing-1',
        rawPayloadHash: 'hash-before-resolve',
      });
      await repo.recordQuarantineBatch('scan-1', [item]);
      const originalId = sim.rows[0].id;
      sim.resolveRow(originalId, terminalState, '2026-11-26T17:05:00.000Z');
      const resolvedSnapshotBefore = JSON.stringify(sim.rows[0]);

      // Subsequent scan sees the same dedupKey -> creates brand new PENDING_REVIEW row; resolved row is untouched.
      const nextScan = await repo.recordQuarantineBatch('scan-2', [
        makeQuarantineItem({
          providerStationId: '777',
          reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
          conflictingStationId: 'st-existing-1',
          detectedAt: new Date('2026-11-26T17:30:00Z'),
          rawPayloadHash: 'hash-after-resolve',
        }),
      ]);

      expect(nextScan).toEqual({ count: 1 });
      expect(sim.rows).toHaveLength(2);
      expect(JSON.stringify(sim.rows[0])).toBe(resolvedSnapshotBefore);
      expect(sim.rows[1].id).not.toBe(originalId);
      expect(sim.rows[1].resolutionState).toBe('PENDING_REVIEW');
      expect(sim.rows[1].resolvedAt).toBeNull();
      expect(sim.rows[1].conflictingStationId).toBe('st-existing-1');
    }
  });

  it.each<string | null | undefined>([undefined, null, '', '   ', '\t\n'])(
    'normalizes %j scanId and conflictingStationId to SQL NULL at both repository and SQL-builder boundaries',
    async (blankOrNull) => {
      const executeRaw = vi.fn().mockResolvedValue(1);
      const repo = new ProviderSyncRepository({
        $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({ $executeRaw: executeRaw })),
      } as unknown as PrismaClient);

      expect(normalizeNullableUuidParam(blankOrNull)).toBeNull();

      const res = await repo.recordQuarantineBatch(blankOrNull, [
        makeQuarantineItem({ conflictingStationId: blankOrNull }),
      ]);
      expect(res).toEqual({ count: 1 });

      const repoSql = executeRaw.mock.calls[0][0] as SqlLike;
      expect(repoSql.values[1]).toBeNull(); // scan_id
      expect(repoSql.values[2]).toBeNull(); // last_scan_id
      expect(repoSql.values[13]).toBeNull(); // conflicting_station_id

      const directSql = buildQuarantineUpsertSql({
        id: '11111111-1111-1111-1111-111111111111',
        scanId: blankOrNull,
        dedupKey: 'deadbeef',
        provider: 'open_charge_map',
        sourceType: 'OPEN_CHARGE_MAP',
        sourceProviderId: '1',
        providerStationId: '502267',
        rawName: 'Station',
        rawLatitude: 23.03,
        rawLongitude: 72.51,
        reason: 'SUSPECTED_COORDINATE_COLLISION',
        reasonDetail: 'detail',
        conflictingStationId: blankOrNull,
        batchCount: 1,
        detectedAtIso: '2026-11-26T17:00:00.000Z',
        lastSeenAtIso: '2026-11-26T17:00:00.000Z',
        rawPayloadHash: 'hash-a',
        initialSnapshotJson: null,
        mergePatchJson: '{}',
      }) as unknown as SqlLike;
      expect(directSql.values[1]).toBeNull(); // scan_id
      expect(directSql.values[2]).toBeNull(); // last_scan_id
      expect(directSql.values[13]).toBeNull(); // conflicting_station_id
    },
  );

  it('preserves valid UUIDs and malformed non-empty UUID strings (never silencing bad non-empty values into NULL)', async () => {
    const validScanUuid = '22222222-2222-2222-2222-222222222222';
    const validConflictUuid = '33333333-3333-3333-3333-333333333333';
    const badScanUuid = 'not-a-valid-scan-uuid';
    const badConflictUuid = 'not-a-valid-conflict-uuid';

    expect(normalizeNullableUuidParam(validScanUuid)).toBe(validScanUuid);
    expect(normalizeNullableUuidParam(`  ${validScanUuid}  `)).toBe(validScanUuid);
    expect(normalizeNullableUuidParam(badScanUuid)).toBe(badScanUuid);

    const executeRaw = vi.fn().mockResolvedValue(1);
    const repo = new ProviderSyncRepository({
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({ $executeRaw: executeRaw })),
    } as unknown as PrismaClient);

    await repo.recordQuarantineBatch(validScanUuid, [
      makeQuarantineItem({ conflictingStationId: validConflictUuid }),
    ]);
    const validSql = executeRaw.mock.calls[0][0] as SqlLike;
    expect(validSql.values[1]).toBe(validScanUuid);
    expect(validSql.values[2]).toBe(validScanUuid);
    expect(validSql.values[13]).toBe(validConflictUuid);

    await repo.recordQuarantineBatch(badScanUuid, [
      makeQuarantineItem({ conflictingStationId: badConflictUuid }),
    ]);
    const badSql = executeRaw.mock.calls[1][0] as SqlLike;
    expect(badSql.values[1]).toBe(badScanUuid);
    expect(badSql.values[2]).toBe(badScanUuid);
    expect(badSql.values[13]).toBe(badConflictUuid);
  });

  it('[SIMULATED] consolidates intra-batch duplicates and processes distinct conflicts in deterministic key order', async () => {
    const sim = createSimulatedQuarantineDb();
    const repo = new ProviderSyncRepository(sim.db);

    const conflictA1 = makeQuarantineItem({
      providerStationId: '999',
      reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
      conflictingStationId: 'st-existing-1',
      detectedAt: new Date('2026-11-26T17:10:00Z'),
      rawPayloadHash: 'hash-a1',
    });
    const conflictA2 = makeQuarantineItem({
      providerStationId: '999',
      reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
      conflictingStationId: 'st-existing-1',
      detectedAt: new Date('2026-11-26T17:11:00Z'),
      rawPayloadHash: 'hash-a2',
    });
    const conflictB = makeQuarantineItem({
      providerStationId: '999',
      reason: QuarantineReasonEnum.SPATIAL_PROXIMITY_REVIEW,
      conflictingStationId: 'st-existing-2',
      detectedAt: new Date('2026-11-26T17:10:00Z'),
      rawPayloadHash: 'hash-b',
    });

    const [res1, res2] = await Promise.all([
      repo.recordQuarantineBatch('scan-worker-1', [conflictB, conflictA1, conflictA2]),
      repo.recordQuarantineBatch('scan-worker-2', [conflictA1, conflictB]),
    ]);

    expect(res1).toEqual({ count: 2 });
    expect(res2).toEqual({ count: 2 });

    expect(sim.rows).toHaveLength(2);
    const byConflict = new Map(sim.rows.map((r) => [r.conflictingStationId, r]));
    expect(byConflict.get('st-existing-1')?.occurrenceCount).toBe(3);
    expect(byConflict.get('st-existing-2')?.occurrenceCount).toBe(2);

    // Every $transaction executes keys in ascending codepoint dedupKey order (deadlock avoidance)
    expect(sim.capturedSql.length).toBe(4);
    const batch1Keys = sim.capturedSql.slice(0, 2).map((q) => String(q.values[3]));
    expect(batch1Keys).toEqual([...batch1Keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });

  it('propagates database errors and rejects unexpected affected-row counts without swallowing', async () => {
    const repoWithDbError = new ProviderSyncRepository({
      $transaction: vi.fn().mockRejectedValue(new Error('P2003 foreign key failed')),
    } as unknown as PrismaClient);

    await expect(repoWithDbError.recordQuarantineBatch('scan-bad', [makeQuarantineItem()])).rejects.toThrow(
      /P2003 foreign key failed/,
    );

    const repoWithUnexpectedAffected = new ProviderSyncRepository({
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({ $executeRaw: vi.fn().mockResolvedValue(0) }),
      ),
    } as unknown as PrismaClient);

    await expect(
      repoWithUnexpectedAffected.recordQuarantineBatch('scan-1', [makeQuarantineItem()]),
    ).rejects.toThrow(/Unexpected affected-row count returned by atomic quarantine upsert/);
  });
});
