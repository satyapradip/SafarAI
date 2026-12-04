import { ApiError } from './api-client';

/**
 * How an account page explains a failed read (Phase 9, DEC-069). The API client already retried a 401 once
 * with a refreshed token; `SESSION_EXPIRED` means that refresh failed, so retrying the request cannot help and
 * the traveler must sign in again. Everything else (offline, 5xx, 503 `*_UNAVAILABLE`) is retryable.
 */
export type AccountLoadFailure = 'SESSION_EXPIRED' | 'OFFLINE' | 'FAILED';

export function accountLoadFailure(error: unknown): AccountLoadFailure {
  if (error instanceof ApiError) {
    if (error.code === 'SESSION_EXPIRED' || error.statusCode === 401) return 'SESSION_EXPIRED';
    if (error.code === 'NETWORK_ERROR') return 'OFFLINE';
  }
  return 'FAILED';
}

export const ACCOUNT_FAILURE_COPY: Record<AccountLoadFailure, { title: string; body: string }> = {
  SESSION_EXPIRED: {
    title: 'Your session has ended',
    body: 'For your security you were signed out. Sign in again to continue; you will come back to this page.',
  },
  OFFLINE: {
    title: 'SafarAI could not be reached',
    body: 'Check your connection and try again. Nothing is shown in place of your data.',
  },
  FAILED: {
    title: 'This could not be loaded',
    body: 'The server could not return your data right now. Try again in a moment. Nothing is shown in its place.',
  },
};
