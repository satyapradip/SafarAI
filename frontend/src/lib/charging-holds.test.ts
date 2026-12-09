import type { ChargingSessionDto } from '@safarai/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  canCancelHold,
  cancelChargingHold,
  chargingHoldStatusLabel,
  formatHoldDateTime,
  holdCancellationError,
  HOLD_REQUEST_TIMEOUT_MS,
  listChargingHolds,
} from '@/lib/charging-holds';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api-client')>(),
  apiClient: vi.fn(),
}));

const client = vi.mocked(apiClient);

beforeEach(() => {
  client.mockReset();
});

describe('charging hold history', () => {
  it('loads the signed-in account from the authenticated endpoint without a user identifier in the URL', async () => {
    const rows = [{ userId: 'owner', holdKind: 'UNKNOWN', operatorConfirmed: null }];
    client.mockResolvedValue(rows);
    const signal = new AbortController().signal;
    await expect(listChargingHolds('owner', signal)).resolves.toEqual(rows);
    expect(client).toHaveBeenCalledWith('/stations/bookings/my', { signal: expect.any(AbortSignal), cache: 'no-store' });
  });

  it('preserves an empty response', async () => {
    client.mockResolvedValue([]);
    await expect(listChargingHolds('owner', new AbortController().signal)).resolves.toEqual([]);
  });

  it('rejects wrong-account data instead of putting it in the history cache', async () => {
    client.mockResolvedValue([{ userId: 'other' }]);
    await expect(listChargingHolds('owner', new AbortController().signal)).rejects.toThrow('could not be verified');
  });

  it('preserves the API error for the account retry and sign-in UI', async () => {
    const error = new ApiError('SERVER_ERROR', 503, 'Unavailable');
    client.mockRejectedValue(error);
    await expect(listChargingHolds('owner', new AbortController().signal)).rejects.toBe(error);
  });

  it.each([
    ['BOOKED', 'Hold recorded', true],
    ['ACTIVE', 'Active record', false],
    ['CANCELLED', 'Cancelled', false],
    ['COMPLETED', 'Completed', false],
    ['UNKNOWN', 'Status unknown', false],
  ] as const)('maps %s to its stored status and supported action', (input, label, cancellable) => {
    const status = input as ChargingSessionDto['status'];
    expect(chargingHoldStatusLabel(status)).toBe(label);
    expect(canCancelHold({ status, slotStartTime: '2026-12-06T10:00:00.001Z' }, Date.parse('2026-12-06T10:00:00Z')))
      .toBe(cancellable);
  });

  it.each([0, -1, -1_800_000])('disallows a BOOKED hold starting %d ms from now', (offset) => {
    const now = Date.parse('2026-12-06T10:00:00Z');
    expect(canCancelHold({ status: 'BOOKED', slotStartTime: new Date(now + offset).toISOString() }, now)).toBe(false);
  });

  it('rejects an offline history read before calling the API', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    try {
      await expect(listChargingHolds('owner', new AbortController().signal)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
      expect(client).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not display invalid and missing dates as real times', () => {
    expect(formatHoldDateTime('')).toBeNull();
    expect(formatHoldDateTime('unknown')).toBeNull();
    expect(formatHoldDateTime('2026-11-15T12:00:00Z')).toContain('2026');
  });
});

describe('charging hold cancellation', () => {
  it('uses DELETE and requires explicit acknowledgement', async () => {
    const deadline = vi.fn();
    client.mockResolvedValueOnce({ success: true, message: 'Cancelled' });
    await expect(cancelChargingHold('id/with/slash', deadline)).resolves.toEqual({ kind: 'confirmed' });
    expect(client).toHaveBeenCalledWith('/stations/bookings/id%2Fwith%2Fslash', {
      method: 'DELETE', authorizationRetrySignal: expect.any(AbortSignal),
    });

    client.mockResolvedValueOnce({ success: true });
    await expect(cancelChargingHold('id', deadline)).resolves.toEqual({ kind: 'unknown' });
    expect(deadline).not.toHaveBeenCalled();
  });

  it('reports the deadline and observes a late acknowledgement on the same request', async () => {
    vi.useFakeTimers();
    try {
      let respond!: (value: unknown) => void;
      client.mockReturnValue(new Promise((resolve) => { respond = resolve; }));
      const deadline = vi.fn();
      const attempt = cancelChargingHold('fixture-hold', deadline);
      await vi.advanceTimersByTimeAsync(HOLD_REQUEST_TIMEOUT_MS);
      expect(deadline).toHaveBeenCalledTimes(1);
      expect(client).toHaveBeenCalledTimes(1);
      expect(client.mock.calls[0][1]?.authorizationRetrySignal?.aborted).toBe(true);
      expect(client.mock.calls[0][1]?.signal).toBeUndefined();

      respond({ success: true, message: 'Cancelled' });
      await expect(attempt).resolves.toEqual({ kind: 'confirmed' });
      expect(client).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [400, 'BAD_REQUEST', 'may have started'],
    [404, 'NOT_FOUND', 'no longer available'],
    [401, 'UNAUTHORIZED', 'Sign in again'],
    [401, 'SESSION_EXPIRED', 'Sign in again'],
    [409, 'CONFLICT', 'may have started'],
  ])('settles a terminal %s %s rejection with safe feedback', async (status, code, text) => {
    const error = new ApiError(code, status, 'Untrusted details');
    client.mockRejectedValueOnce(error);
    await expect(cancelChargingHold('id', vi.fn())).resolves.toEqual({ kind: 'rejected', error });
    expect(holdCancellationError(error)).toContain(text);
    expect(holdCancellationError(error)).not.toContain(error.message);
  });

  it.each([
    [0, 'NETWORK_ERROR'],
    [400, 'SERVER_ERROR'],
    [408, 'HTTP_408'],
    [500, 'INTERNAL_SERVER_ERROR'],
    [503, 'SERVICE_UNAVAILABLE'],
  ])('keeps %s %s outcomes unknown', async (status, code) => {
    client.mockRejectedValueOnce(new ApiError(code, status, 'Untrusted details'));
    await expect(cancelChargingHold('id', vi.fn())).resolves.toEqual({ kind: 'unknown' });
  });
});
