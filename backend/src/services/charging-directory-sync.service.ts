import { setTimeout as sleep } from 'node:timers/promises';
import { ScanCollisionEvaluator } from '../domain/charging/quarantine.js';
import type { ProviderScanOutcome } from '../domain/charging/reconciliation.js';
import type { ChargingFetchPageResult, ChargingProviderFailure, ChargingStationProviderAdapter, IncomingQuarantineItem } from '../providers/charging/charging-provider.js';
import type { ProviderSyncRepository } from '../repositories/provider-sync.repository.js';

type SyncRepository = Pick<ProviderSyncRepository, 'findDirectoryCursor' | 'createScan' | 'finishScan' |
  'persistDirectoryStation' | 'recordQuarantineBatch'>;

const PAGE_SIZE = 25;
const MAX_PAGES = 4;
const PAGE_SPACING_MS = 750;

class ScanFailure extends Error {
  constructor(readonly category: string, readonly outcome: ProviderScanOutcome) { super(category); }
}

async function fetchWithRetry<T extends { ok: true }>(
  fetch: () => Promise<T | { ok: false; failure: ChargingProviderFailure }>, signal: AbortSignal,
): Promise<T> {
  const first = await fetch();
  if (first.ok) return first;

  const { failure } = first;
  const retryable = ['NETWORK', 'TIMEOUT', 'HTTP_5XX', 'RATE_LIMITED'].includes(failure.kind);
  let finalFailure = failure;
  if (retryable && (failure.retryAfterMs ?? 0) <= 5_000) {
    await sleep(Math.max(1_500, failure.retryAfterMs ?? 0), undefined, { signal });
    const second = await fetch();
    if (second.ok) return second;
    finalFailure = second.failure;
  }
  const outcome = finalFailure.kind === 'RATE_LIMITED' ? 'RATE_LIMITED'
    : finalFailure.kind === 'TIMEOUT' ? 'TIMED_OUT'
    : finalFailure.kind === 'INVALID_RESPONSE' ? 'MALFORMED' : 'FAILED';
  throw new ScanFailure(finalFailure.kind, outcome);
}

/** This bounded catalog scan never interprets absence as deletion or live evidence. */
export async function runChargingDirectorySync(
  adapter: ChargingStationProviderAdapter, repository: SyncRepository, signal: AbortSignal,
) {
  if (!adapter.isConfigured()) throw new ScanFailure('NOT_CONFIGURED', 'FAILED');
  signal.throwIfAborted();
  const cursorIn = await repository.findDirectoryCursor(adapter.provider);
  const scan = await repository.createScan({ provider: adapter.provider, sourceType: adapter.sourceType,
    scanKind: 'BOUNDED_SAMPLE', cursorIn });

  let cursor = cursorIn;
  let reachedEnd = false;
  let sourceWatermark: Date | null = null;
  let outcome: ProviderScanOutcome = 'COMPLETED';
  let failureCategory: string | undefined;
  const counts = { pagesFetched: 0, pagesFailed: 0, recordsObserved: 0, recordsCreated: 0,
    recordsUpdated: 0, recordsQuarantined: 0, recordsRejected: 0 };
  let fetching = true;

  try {
    const references = adapter.fetchReferenceProviders?.bind(adapter);
    if (references) await fetchWithRetry(() => references(signal), signal);
    const collisions = new ScanCollisionEvaluator();
    const quarantined: IncomingQuarantineItem[] = [];
    const seen = new Set<string>();

    while (!reachedEnd && counts.pagesFetched < MAX_PAGES) {
      await sleep(PAGE_SPACING_MS, undefined, { signal });
      const page = await fetchWithRetry<Extract<ChargingFetchPageResult, { ok: true }>>(
        () => adapter.fetchPage({ countryCode: 'IN', maxResults: PAGE_SIZE, cursor }, signal), signal,
      );
      const size = page.records.length + page.quarantined.length;
      if (size > PAGE_SIZE || (!page.reachedEnd && (!page.nextCursor || !/^\d{1,15}$/.test(page.nextCursor) ||
          Number(page.nextCursor) <= Number(cursor ?? '0')))) {
        throw new ScanFailure('INVALID_PAGE', 'MALFORMED');
      }
      for (const record of page.records) {
        if (record.provider !== adapter.provider || record.sourceType !== adapter.sourceType || seen.has(record.providerStationId)) {
          throw new ScanFailure('UNEXPECTED_RECORD_IDENTITY', 'MALFORMED');
        }
        seen.add(record.providerStationId);
      }
      counts.pagesFetched += 1;
      counts.recordsObserved += size;
      collisions.addPage(page.records);
      quarantined.push(...page.quarantined);
      reachedEnd = page.reachedEnd;
      cursor = reachedEnd ? null : page.nextCursor;
      if (page.sourceWatermark && (!sourceWatermark || page.sourceWatermark > sourceWatermark)) sourceWatermark = page.sourceWatermark;
    }

    fetching = false;
    const accepted = collisions.evaluate();
    quarantined.push(...accepted.quarantined);
    for (const record of accepted.clean) {
      signal.throwIfAborted();
      const result = await repository.persistDirectoryStation(record, signal);
      if (result === 'CREATED') counts.recordsCreated += 1;
      else if (result === 'UPDATED') counts.recordsUpdated += 1;
      else if (result === 'SKIPPED') counts.recordsRejected += 1;
      else quarantined.push(result);
    }
    signal.throwIfAborted();
    counts.recordsQuarantined = (await repository.recordQuarantineBatch(scan.id, quarantined)).count;
  } catch (error) {
    if (fetching) counts.pagesFailed += 1;
    outcome = signal.aborted ? 'INTERRUPTED' : error instanceof ScanFailure ? error.outcome : 'FAILED';
    failureCategory = signal.aborted ? 'INTERRUPTED' : error instanceof ScanFailure ? error.category : 'PROCESSING_ERROR';
  }

  await repository.finishScan({ scanId: scan.id, scanKind: 'BOUNDED_SAMPLE', isComplete: false,
    startedFromBeginning: cursorIn === null, cursorIn, cursorOut: outcome === 'COMPLETED' ? cursor : cursorIn,
    reachedEnd, outcome, completedAt: new Date(), sourceWatermark, failureCategory, ...counts });
  return { outcome, failureCategory, ...counts };
}
