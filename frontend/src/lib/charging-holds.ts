import type { ChargingSessionDto } from '@safarai/types';
import { apiClient, ApiError } from '@/lib/api-client';

export const CHARGING_HOLDS_PATH = '/stations/bookings';
const BOOKINGS_ENDPOINT = '/stations/bookings';

export function canCancelHold(hold: Pick<ChargingSessionDto, 'status' | 'slotStartTime'>, now: number): boolean {
  return hold.status === 'BOOKED' && Date.parse(hold.slotStartTime) > now;
}

export const HOLD_REQUEST_TIMEOUT_MS = 10_000;

export function holdHistoryOfflineError(): ApiError {
  return new ApiError('NETWORK_ERROR', 0, 'Reconnect to load your charging holds.');
}

const STATUS_LABELS: Record<ChargingSessionDto['status'], string> = {
  BOOKED: 'Hold recorded',
  ACTIVE: 'Active record',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export function chargingHoldStatusLabel(status: ChargingSessionDto['status']): string {
  return Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : 'Status unknown';
}

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

export function formatHoldDateTime(value: string): string | null {
  const date = new Date(value || Number.NaN);
  return Number.isFinite(date.getTime()) ? dateTimeFormat.format(date) : null;
}

export async function listChargingHolds(userId: string, signal: AbortSignal): Promise<ChargingSessionDto[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw holdHistoryOfflineError();
  const holds = await apiClient<ChargingSessionDto[]>(`${BOOKINGS_ENDPOINT}/my`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(HOLD_REQUEST_TIMEOUT_MS)]),
    cache: 'no-store',
  });
  if (!Array.isArray(holds) || holds.some((hold) => hold?.userId !== userId)) {
    throw new Error('SafarAI returned hold history that could not be verified.');
  }
  return holds;
}

export type HoldCancellationResult =
  | { kind: 'confirmed' }
  | { kind: 'rejected'; error: ApiError }
  | { kind: 'unknown' };

const DEFINITIVE_CANCELLATION_ERRORS: Partial<Record<number, readonly string[]>> = {
  400: ['BAD_REQUEST'],
  401: ['UNAUTHORIZED', 'SESSION_EXPIRED'],
  403: ['FORBIDDEN'],
  404: ['NOT_FOUND'],
  409: ['CONFLICT'],
};

export async function cancelChargingHold(holdId: string, onDeadline: () => void): Promise<HoldCancellationResult> {
  const authorizationRetry = new AbortController();
  const deadline = setTimeout(() => {
    // Prevent a late auth retry. Keep the dispatched DELETE open to receive a terminal response.
    authorizationRetry.abort();
    onDeadline();
  }, HOLD_REQUEST_TIMEOUT_MS);
  try {
    const result = await apiClient<{ success: boolean; message: string }>(
      `${BOOKINGS_ENDPOINT}/${encodeURIComponent(holdId)}`,
      { method: 'DELETE', authorizationRetrySignal: authorizationRetry.signal },
    );
    const acknowledged = result?.success === true && typeof result.message === 'string' && result.message.length > 0;
    return { kind: acknowledged ? 'confirmed' : 'unknown' };
  } catch (error) {
    if (error instanceof ApiError && DEFINITIVE_CANCELLATION_ERRORS[error.statusCode]?.includes(error.code)) {
      return { kind: 'rejected', error };
    }
    return { kind: 'unknown' };
  } finally {
    clearTimeout(deadline);
  }
}

export function holdCancellationError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 400 || error.statusCode === 409) {
      return 'This hold may have started, changed or already been cancelled. Check your refreshed history.';
    }
    if (error.statusCode === 404) {
      return 'This hold is no longer available to your account. Check the refreshed history.';
    }
    if (error.statusCode === 401) {
      return 'Your session has ended. Sign in again to manage your holds.';
    }
    if (error.statusCode === 403) {
      return 'Your account does not have permission to cancel this hold.';
    }
  }
  return 'SafarAI could not confirm the cancellation. Check your history before trying again.';
}
