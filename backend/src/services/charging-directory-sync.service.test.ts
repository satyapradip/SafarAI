import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChargingFetchPageResult, ChargingStationProviderAdapter, NormalizedStationRecord } from '../providers/charging/charging-provider.js';
import { runChargingDirectorySync } from './charging-directory-sync.service.js';

function page(id: string): ChargingFetchPageResult {
  const record = { provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', providerStationId: id,
    name: 'Test site', latitude: 19, longitude: 73, address: 'Test address', availabilityState: 'UNKNOWN' } as NormalizedStationRecord;
  return { ok: true, records: [record], quarantined: [], nextCursor: id, reachedEnd: false, hasMore: true,
    sourceWatermark: null, httpStatus: 200, bytes: 100, rawPayloadHash: 'fixture' };
}

function harness(cursor: string | null = null) {
  const fetchPage = vi.fn();
  const adapter = { provider: 'open_charge_map', sourceType: 'OPEN_CHARGE_MAP', isConfigured: () => true,
    fetchPage } as unknown as ChargingStationProviderAdapter;
  const repo = {
    findDirectoryCursor: vi.fn().mockResolvedValue(cursor), createScan: vi.fn().mockResolvedValue({ id: 'scan' }),
    finishScan: vi.fn().mockResolvedValue(undefined), persistDirectoryStation: vi.fn().mockResolvedValue('CREATED'),
    recordQuarantineBatch: vi.fn().mockResolvedValue({ count: 0 }),
  };
  function run() { return runChargingDirectorySync(adapter, repo, new AbortController().signal); }
  return { adapter, repo, fetchPage, run };
}

describe('bounded charging directory worker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('writes vetted pages and checkpoints only a successful bounded scan', async () => {
    const { repo, fetchPage, run } = harness('9');
    fetchPage.mockResolvedValueOnce(page('10')).mockResolvedValueOnce({ ...page('10'), records: [], reachedEnd: true, nextCursor: null, hasMore: false });
    const result = run();
    await vi.runAllTimersAsync();
    await expect(result).resolves.toMatchObject({ outcome: 'COMPLETED', recordsCreated: 1, pagesFetched: 2 });
    expect(fetchPage).toHaveBeenNthCalledWith(1, { countryCode: 'IN', cursor: '9', maxResults: 25 }, expect.any(AbortSignal));
    expect(repo.persistDirectoryStation).toHaveBeenCalledWith(expect.objectContaining({ availabilityState: 'UNKNOWN' }), expect.any(AbortSignal));
    expect(repo.finishScan).toHaveBeenCalledWith(expect.objectContaining({ cursorOut: null, isComplete: false, reachedEnd: true }));
  });

  it('keeps the previous cursor and never writes a partial fetched batch after provider failure', async () => {
    const { repo, fetchPage, run } = harness('9');
    fetchPage.mockResolvedValueOnce(page('10')).mockResolvedValue({ ok: false,
      failure: { kind: 'RATE_LIMITED', detail: 'rate limited', retryAfterMs: 60_000 } });
    const result = run();
    await vi.runAllTimersAsync();
    await expect(result).resolves.toMatchObject({ outcome: 'RATE_LIMITED', pagesFetched: 1, pagesFailed: 1 });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(repo.persistDirectoryStation).not.toHaveBeenCalled();
    expect(repo.finishScan).toHaveBeenCalledWith(expect.objectContaining({ cursorOut: '9', isComplete: false }));
  });

  it('rejects a stalled cursor and leaves any new data out of the directory', async () => {
    const { repo, fetchPage, run } = harness('10');
    fetchPage.mockResolvedValue(page('10'));
    const result = run();
    await vi.runAllTimersAsync();
    await expect(result).resolves.toMatchObject({ outcome: 'MALFORMED', failureCategory: 'INVALID_PAGE' });
    expect(repo.persistDirectoryStation).not.toHaveBeenCalled();
  });
});
