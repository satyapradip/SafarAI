import { ApiResponse, ApiErrorResponse, UserDto } from '@safarai/types';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

// In-memory access token storage (never localStorage, never a URL).
let currentAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function setAccessToken(token: string | null) {
  if (token === currentAccessToken) return;
  currentAccessToken = token;
  // Realtime reconnects with the new token (SocketProvider); a listener failure never breaks auth.
  tokenListeners.forEach((listener) => {
    try {
      listener(token);
    } catch {
      // ignore
    }
  });
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

/** Called after every access-token change (sign-in, refresh, sign-out). Returns the unsubscribe function. */
export function subscribeAccessToken(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export interface RefreshedSession {
  accessToken: string;
  user?: UserDto;
}

// This marker contains no account data. It also blocks automatic refresh if the logout response is lost.
export const SIGN_OUT_KEY = 'safarai:sign-out';
type SignOutState = 'pending' | 'complete' | null;
let pageSignOut: SignOutState = null;
let localMarkerWriteFailed = false;

export function signOutState(): SignOutState {
  if (typeof window === 'undefined' || localMarkerWriteFailed) return pageSignOut;
  try {
    const stored = window.localStorage.getItem(SIGN_OUT_KEY);
    return stored === 'pending' || stored === 'complete' ? stored : null;
  } catch {
    return pageSignOut;
  }
}

// An actual localStorage change from another tab supersedes a page-only fallback.
export function observeSignOutState(value: string | null): SignOutState {
  pageSignOut = value === 'pending' || value === 'complete' ? value : null;
  localMarkerWriteFailed = false;
  return signOutState();
}

export function setSignOutState(state: SignOutState) {
  pageSignOut = state;
  if (typeof window === 'undefined') return;
  try {
    if (state) window.localStorage.setItem(SIGN_OUT_KEY, state);
    else window.localStorage.removeItem(SIGN_OUT_KEY);
    localMarkerWriteFailed = false;
  } catch {
    // Reads can succeed after a quota-denied write and return a stale marker.
    localMarkerWriteFailed = true;
  }
}

// Only input since the last successful rotation is reported. Never persist tokens or input data.
let lastInputAt: number | null = null;
export function recordSessionInput() {
  lastInputAt = Date.now();
}

let refreshInFlight: Promise<RefreshedSession> | null = null;
let refreshAbort: AbortController | null = null;
/**
 * Incremented when the session ends on this page (sign-out). A refresh that started before the session ended
 * must not apply its token afterwards: that would silently sign the page back in after the traveler signed out.
 */
let sessionEpoch = 0;

export function getSessionEpoch(): number {
  return sessionEpoch;
}

/** Thrown by `refreshSession` when the session ended while the refresh was in flight. */
export const SESSION_ENDED = 'Session ended during refresh';

/**
 * Rotates the refresh cookie for a new access token. Single-flight for the whole page: every caller (API
 * retries, session restore, realtime) shares one request, because refresh tokens rotate and a second
 * concurrent use of the same cookie is treated as replay by the backend (R1-D). A failure clears the token;
 * a result that arrives after `endSession()` is discarded.
 */
export function refreshSession(): Promise<RefreshedSession> {
  if (signOutState()) return Promise.reject(new Error(SESSION_ENDED));
  if (!refreshInFlight) {
    const startedIn = sessionEpoch;
    const controller = new AbortController();
    refreshAbort = controller;
    const rotate = async () => {
      // A sign-out can happen while another tab holds the rotation lock.
      if (controller.signal.aborted || sessionEpoch !== startedIn || signOutState()) throw new Error(SESSION_ENDED);
      const inputAt = lastInputAt;
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        body: inputAt === null ? undefined : JSON.stringify({ activityAgeMs: Math.max(0, Date.now() - inputAt) }),
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Refresh token expired');
      const body: ApiResponse<{ accessToken: string; user?: UserDto }> = await res.json();
      const accessToken = body?.data?.accessToken;
      if (typeof accessToken !== 'string' || accessToken.length === 0) throw new Error('Refresh returned no token');
      if (sessionEpoch !== startedIn || signOutState()) throw new Error(SESSION_ENDED);
      if (lastInputAt === inputAt) lastInputAt = null;
      setAccessToken(accessToken);
      return { accessToken, user: body.data.user };
    };
    // Same-origin tabs share the HttpOnly cookie. Wait until the previous response
    // has installed its replacement before sending the next refresh. Tokens stay in memory.
    const locks = typeof window !== 'undefined' ? window.navigator?.locks : undefined;
    const rotation = locks ? locks.request('safarai:refresh', { signal: controller.signal }, rotate) : rotate();
    const refresh = Promise.resolve(rotation)
      .catch((err: unknown) => {
        // Only the session this refresh belonged to is cleared; a newer sign-in is never touched.
        if (sessionEpoch === startedIn) setAccessToken(null);
        throw err;
      })
      .finally(() => {
        if (refreshInFlight === refresh) {
          refreshInFlight = null;
          refreshAbort = null;
        }
      });
    refreshInFlight = refresh;
  }
  return refreshInFlight;
}

/**
 * Ends the session on this page now: clears the token (realtime reconnects anonymously) and makes any refresh
 * still in flight discard its result. Call it before the sign-out request.
 */
export function endSession(): number {
  lastInputAt = null;
  sessionEpoch += 1;
  refreshAbort?.abort();
  refreshAbort = null;
  refreshInFlight = null;
  setAccessToken(null);
  return sessionEpoch;
}

/** Shown when the SafarAI server cannot be reached at all (no HTTP response). */
export const NETWORK_ERROR_MESSAGE = 'SafarAI could not be reached. Check your connection and try again.';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Stop a single request from waiting without aborting the shared session refresh. */
async function waitForRefresh(signal?: AbortSignal | null): Promise<RefreshedSession> {
  if (!signal) return refreshSession();

  signal.throwIfAborted();
  let stopWaiting: () => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => {
    stopWaiting = () => reject(signal.reason);
    signal.addEventListener('abort', stopWaiting, { once: true });
  });
  try {
    return await Promise.race([refreshSession(), aborted]);
  } finally {
    signal.removeEventListener('abort', stopWaiting);
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit & { authorizationRetrySignal?: AbortSignal } = {}
): Promise<T> {
  const startedIn = sessionEpoch;
  const requireCurrentSession = () => {
    if (startedIn !== sessionEpoch) throw new ApiError('SESSION_CHANGED', 401, 'Your sign-in session changed.');
  };
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  // The token this request is sent with; a 401 for an older token than the current one needs no new refresh.
  const sentToken = currentAccessToken;
  if (sentToken) {
    headers.set('Authorization', `Bearer ${sentToken}`);
  }

  const { authorizationRetrySignal, ...requestOptions } = options;
  const config: RequestInit = {
    ...requestOptions,
    headers,
    credentials: 'include', // Includes httpOnly cookies for refresh token rotation
  };

  let response: Response;
  try {
    response = await fetch(url, config);
  } catch {
    requireCurrentSession();
    // The browser's own text ("Failed to fetch", "Load failed", ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦) differs per browser and means nothing to a
    // traveler; the code stays NETWORK_ERROR for callers that branch on it.
    throw new ApiError('NETWORK_ERROR', 0, NETWORK_ERROR_MESSAGE);
  }
  requireCurrentSession();

  // 401: retry once with a newer token. If another caller already rotated the token while this request was in
  // flight, use that token (a second rotation is not needed); otherwise share one refresh (refreshSession).
  // Sign-in, registration, refresh and sign-out never trigger a refresh.
  if (response.status === 401 && !authorizationRetrySignal?.aborted && !/\/auth\/(login|register|refresh|logout)(\?|$)/.test(endpoint)) {
    let newAccessToken: string | undefined;
    const current = currentAccessToken;
    if (current && current !== sentToken) {
      newAccessToken = current;
    } else {
      try {
        const refreshSignal = config.signal && authorizationRetrySignal
          ? AbortSignal.any([config.signal, authorizationRetrySignal])
          : config.signal ?? authorizationRetrySignal;
        ({ accessToken: newAccessToken } = await waitForRefresh(refreshSignal));
      } catch {
        requireCurrentSession();
        if (config.signal?.aborted) throw new ApiError('NETWORK_ERROR', 0, NETWORK_ERROR_MESSAGE);
        if (!authorizationRetrySignal?.aborted) {
          throw new ApiError('SESSION_EXPIRED', 401, 'Session expired. Please sign in again.');
        }
      }
    }
    requireCurrentSession();
    // A caller may close the retry window while keeping already dispatched responses observable.
    if (newAccessToken && !authorizationRetrySignal?.aborted) {
      headers.set('Authorization', `Bearer ${newAccessToken}`);
      try {
        config.signal?.throwIfAborted();
        response = await fetch(url, { ...config, headers });
      } catch {
        requireCurrentSession();
        throw new ApiError('NETWORK_ERROR', 0, NETWORK_ERROR_MESSAGE);
      }
    }
  }

  // Robust response parsing
  const rawText = await response.text();
  requireCurrentSession();
  // A parsed JSON body: normally the API envelope ({ success, data } or { success: false, error }).
  let data: unknown;
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    if (!response.ok) {
      // R1-F: a non-JSON error body (proxy page, stack trace) is never shown to the traveler.
      throw new ApiError('SERVER_ERROR', response.status, `The server could not complete the request (HTTP ${response.status}). Please try again.`);
    }
    return rawText as unknown as T;
  }

  if (!response.ok || (data as { success?: unknown }).success === false) {
    const errData = data as ApiErrorResponse;
    throw new ApiError(
      errData?.error?.code || `HTTP_${response.status}`,
      response.status,
      errData?.error?.message || `Request failed with status ${response.status}`,
      errData?.error?.details
    );
  }

  if (data && typeof data === 'object' && 'data' in data && (data as { success?: unknown }).success !== undefined) {
    return (data as ApiResponse<T>).data;
  }

  return data as T;
}
