import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient, getSessionEpoch, endSession } from '@/lib/api-client';
import { createChargingHoldOperations } from '@/lib/charging-hold-operations';
import { canCancelHold, HOLD_REQUEST_TIMEOUT_MS } from '@/lib/charging-holds';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api-client')>(),
  apiClient: vi.fn(),
}));

const request = vi.mocked(apiClient);
const row = (id: string, status: 'BOOKED' | 'CANCELLED' = 'BOOKED', userId = 'owner') => ({
  id, status, userId, slotStartTime: new Date(Date.now() + 60_000).toISOString(),
});
let cache: QueryClient;

function account(userId = 'owner') {
  return createChargingHoldOperations(cache, userId, getSessionEpoch());
}

function history(operations: ReturnType<typeof account>, rows: ReturnType<typeof row>[]) {
  request.mockResolvedValueOnce(rows);
  return operations.loadHistory(new AbortController().signal);
}

function state(operations: ReturnType<typeof account>) {
  return cache.getQueryData<{ holds: ReadonlyMap<string, { phase: string }>; feedback: { holdId: string; success: boolean; title: string } | null }>(
    operations.operationsKey,
  );
}

function holdPendingResponse() {
  let resolve!: (body: unknown) => void;
  let reject!: (error: unknown) => void;
  request.mockReturnValueOnce(new Promise((done, fail) => { resolve = done; reject = fail; }));
  return { resolve, reject };
}

beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset();
  cache = new QueryClient();
});
afterEach(() => {
  cache.clear();
  vi.useRealTimers();
});

describe('charging hold operations', () => {
  it('keeps a timed-out BOOKED hold protected across navigation and repeated reads until late acknowledgement and reconciliation', async () => {
    const original = account();
    const reply = holdPendingResponse();
    const cancellation = original.cancelHold('first');
    expect(state(original)?.holds.get('first')?.phase).toBe('sending');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);

    const returned = account();
    for (let read = 0; read < 2; read++) {
      await history(returned, [row('first'), row('second')]);
      expect(state(returned)).toMatchObject({ feedback: { success: false } });
      expect(state(returned)?.holds.get('first')?.phase).toBe('unknown');
      await returned.cancelHold('first');
    }
    expect(request.mock.calls.filter(([path]) => path.endsWith('/first'))).toHaveLength(1);

    request.mockResolvedValueOnce({ success: true, message: 'Cancelled' });
    await returned.cancelHold('second');
    expect(state(returned)?.holds.get('second')?.phase).toBe('confirmed');
    expect(state(returned)?.holds.get('first')?.phase).toBe('unknown');

    reply.resolve({ success: true, message: 'Cancelled' });
    await cancellation;
    expect(state(returned)?.feedback).toMatchObject({ holdId: 'second', success: true });
    expect(state(returned)?.holds.get('first')?.phase).toBe('confirmed');
    await history(returned, [row('first'), row('second', 'CANCELLED')]);
    expect(state(returned)?.holds.has('first')).toBe(true);
    await history(returned, [row('first', 'CANCELLED'), row('second', 'CANCELLED')]);
    expect(state(returned)?.holds.size).toBe(0);
    expect(request.mock.calls.filter(([path]) => path.endsWith('/first'))).toHaveLength(1);
  });

  it('clears a definitive late rejection after fresh history and allows a new eligible confirmation', async () => {
    const operations = account();
    const reply = holdPendingResponse();
    const cancellation = operations.cancelHold('first');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    reply.reject(new ApiError('CONFLICT', 409, 'Conflict'));
    await cancellation;
    expect(state(operations)?.holds.get('first')?.phase).toBe('rejected');
    const [eligible] = await history(operations, [row('first')]);
    expect(state(operations)?.holds.has('first')).toBe(false);
    expect(state(operations)?.feedback).toMatchObject({ holdId: 'first', success: false, title: 'Cancellation declined' });
    expect(canCancelHold(eligible, Date.now())).toBe(true);
    expect(canCancelHold(eligible, Date.parse(eligible.slotStartTime))).toBe(false);
    request.mockResolvedValueOnce({ success: true, message: 'Cancelled' });
    await operations.cancelHold('first');
    expect(request.mock.calls.filter(([path]) => path.endsWith('/first'))).toHaveLength(2);
  });

  it('clears transport ambiguity on authoritative terminal state without inventing an acknowledgement', async () => {
    const operations = account();
    request.mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 0, 'Offline'));
    await operations.cancelHold('first');
    await history(operations, [row('first')]);
    expect(state(operations)?.holds.get('first')?.phase).toBe('unknown');
    await history(operations, [row('first', 'CANCELLED')]);
    expect(state(operations)?.holds.has('first')).toBe(false);
    expect(state(operations)?.feedback).toBeNull();
  });

  it('retires uncertainty when history shows CANCELLED and accepts a later valid acknowledgement', async () => {
    const operations = account();
    const reply = holdPendingResponse();
    const cancellation = operations.cancelHold('first');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    expect(state(operations)?.feedback).toMatchObject({
      holdId: 'first', success: false, title: 'Cancellation could not be confirmed',
    });

    const returned = account();
    for (let read = 0; read < 2; read++) {
      await history(returned, [row('first')]);
      expect(state(returned)?.holds.get('first')?.phase).toBe('unknown');
      await returned.cancelHold('first');
    }
    expect(request.mock.calls.filter(([path]) => path.endsWith('/first'))).toHaveLength(1);

    const [cancelled] = await history(returned, [row('first', 'CANCELLED')]);
    expect(canCancelHold(cancelled, Date.now())).toBe(false);
    expect(state(returned)?.holds.has('first')).toBe(false);
    expect(state(returned)?.feedback).toBeNull();

    reply.resolve({ success: true, message: 'Cancelled' });
    await cancellation;
    expect(state(returned)?.feedback).toMatchObject({ holdId: 'first', success: true, title: 'Hold cancelled' });
    expect(state(returned)?.holds.has('first')).toBe(false);
    expect(request.mock.calls.filter(([path]) => path.endsWith('/first'))).toHaveLength(1);
  });

  it('does not restore uncertainty if terminal history arrives before the deadline', async () => {
    const operations = account();
    const reply = holdPendingResponse();
    const cancellation = operations.cancelHold('first');
    await history(operations, [row('first', 'CANCELLED')]);
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    expect(state(operations)?.holds.has('first')).toBe(false);
    expect(state(operations)?.feedback).toBeNull();

    reply.reject(new ApiError('NETWORK_ERROR', 0, 'Offline'));
    await cancellation;
    expect(state(operations)?.feedback).toBeNull();
  });

  it('only reports success after acknowledgement when it arrives before terminal history', async () => {
    const operations = account();
    const reply = holdPendingResponse();
    const cancellation = operations.cancelHold('first');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    expect(state(operations)?.feedback?.success).toBe(false);

    reply.resolve({ success: true, message: 'Cancelled' });
    await cancellation;
    expect(state(operations)?.feedback).toMatchObject({ holdId: 'first', success: true });
    await history(operations, [row('first')]);
    expect(state(operations)?.holds.get('first')?.phase).toBe('confirmed');
    await history(operations, [row('first', 'CANCELLED')]);
    expect(state(operations)?.holds.has('first')).toBe(false);
    expect(state(operations)?.feedback).toMatchObject({ holdId: 'first', success: true });
  });

  it('does not let an older acknowledged hold replace newer cancellation feedback', async () => {
    const operations = account();
    const old = holdPendingResponse();
    const earlier = operations.cancelHold('first');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    await history(operations, [row('first', 'CANCELLED'), row('second')]);

    request.mockRejectedValueOnce(new ApiError('BAD_REQUEST', 400, 'Rejected'));
    await operations.cancelHold('second');
    const newerFeedback = state(operations)?.feedback;
    expect(newerFeedback).toMatchObject({ holdId: 'second', success: false });

    old.resolve({ success: true, message: 'Cancelled' });
    await earlier;
    expect(state(operations)?.feedback).toBe(newerFeedback);
    expect(state(operations)?.holds.get('second')?.phase).toBe('rejected');
  });

  it('ignores late responses after the account epoch and cache change', async () => {
    const old = account();
    const oldWrite = holdPendingResponse();
    const sending = old.cancelHold('same-id');
    await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
    await history(old, [row('same-id', 'CANCELLED')]);
    const oldRead = holdPendingResponse();
    const loading = old.loadHistory(new AbortController().signal);
    endSession();
    cache.clear();

    const current = account('other');
    const newWrite = holdPendingResponse();
    const newSending = current.cancelHold('same-id');
    oldWrite.resolve({ success: true, message: 'Cancelled' });
    oldRead.resolve([row('same-id', 'CANCELLED')]);
    await Promise.all([sending, loading]);
    expect(state(old)).toBeUndefined();
    expect(state(current)).toMatchObject({ feedback: null });
    expect(state(current)?.holds.get('same-id')?.phase).toBe('sending');

    newWrite.resolve({ success: true, message: 'Cancelled' });
    await newSending;
    await history(current, [row('same-id', 'CANCELLED', 'other')]);
    expect(state(current)?.holds.size).toBe(0);
  });
});
