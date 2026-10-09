import { createHash } from 'node:crypto';
import { TRANSIENT_FAILURES, type ProviderFailure, type RoutingRuntime } from './routing-provider.js';

/** A completed HTTP exchange whose body was read. Non-2xx responses are returned for the adapter to classify. */
export interface HttpExchange {
  status: number;
  /** Parsed JSON body, or undefined when the body is not JSON. */
  json: unknown;
  /** SHA-256 of the raw body (provenance `rawPayloadHash`). */
  bodyHash: string;
}

export type HttpResult =
  | { ok: true; exchange: HttpExchange; tries: number }
  | { ok: false; failure: ProviderFailure; tries: number };

export interface HttpRequest {
  url: string;
  init: RequestInit;
  /** Per-attempt timeout; each attempt is also cut short at the overall deadline. */
  timeoutMs: number;
  /** Overall deadline (epoch ms on the runtime clock) shared by all attempts and retries. */
  deadlineAt: number;
  /** Description of the endpoint used in failure details; must not contain credentials. */
  safeTarget: string;
}

const MAX_TRIES = 2;
const BACKOFF_BASE_MS = 250;
/** An attempt with less time than this left is not started. */
const MIN_ATTEMPT_MS = 100;

/** Classify a status that is not success. 2xx and the 4xx the adapter must inspect are returned as exchanges. */
export function classifyHttpStatus(status: number, safeTarget: string): ProviderFailure | null {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) {
    return { kind: 'AUTH', detail: `${safeTarget} rejected the credentials (HTTP ${status})`, httpStatus: status };
  }
  if (status === 429) {
    return { kind: 'RATE_LIMITED', detail: `${safeTarget} rate limited the request (HTTP 429)`, httpStatus: status };
  }
  if (status >= 500) {
    return { kind: 'HTTP_5XX', detail: `${safeTarget} failed (HTTP ${status})`, httpStatus: status };
  }
  return { kind: 'HTTP_4XX', detail: `${safeTarget} rejected the request (HTTP ${status})`, httpStatus: status };
}

const deadlineFailure = (safeTarget: string): ProviderFailure => ({
  kind: 'DEADLINE_EXCEEDED',
  detail: `${safeTarget} did not answer before the routing deadline`,
});

async function attemptOnce(
  req: HttpRequest,
  runtime: RoutingRuntime,
  timeoutMs: number,
  limitedByDeadline: boolean,
): Promise<{ ok: true; exchange: HttpExchange } | { ok: false; failure: ProviderFailure }> {
  const controller = new AbortController();
  const cancelTimer = runtime.schedule(timeoutMs, () => controller.abort());
  try {
    const response = await runtime.fetch(req.url, { ...req.init, signal: controller.signal });
    const text = await response.text();
    let json: unknown;
    try {
      json = text.length > 0 ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return {
      ok: true,
      exchange: { status: response.status, json, bodyHash: createHash('sha256').update(text).digest('hex') },
    };
  } catch (err) {
    if (controller.signal.aborted || (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'))) {
      if (limitedByDeadline) return { ok: false, failure: deadlineFailure(req.safeTarget) };
      return { ok: false, failure: { kind: 'TIMEOUT', detail: `${req.safeTarget} timed out after ${timeoutMs} ms` } };
    }
    // Error messages from fetch can echo the URL (and so a query-string key); never forward them.
    return { ok: false, failure: { kind: 'NETWORK', detail: `${req.safeTarget} was unreachable` } };
  } finally {
    cancelTimer();
  }
}

/**
 * Perform a request with at most one retry, and only for transient failures (timeout, network,
 * HTTP 5xx), after exponential backoff with jitter. Auth errors, other 4xx, rate limits and
 * unparseable bodies are never retried. Every attempt, backoff and retry fits inside the overall
 * deadline: an attempt is clamped to the time left, and no attempt or retry starts once too little
 * is left; that is reported as DEADLINE_EXCEEDED.
 */
export async function requestWithRetry(req: HttpRequest, runtime: RoutingRuntime): Promise<HttpResult> {
  const remaining = () => req.deadlineAt - runtime.now().getTime();
  let lastFailure: ProviderFailure | null = null;
  let tries = 0;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    if (attempt > 1) {
      const backoff = BACKOFF_BASE_MS * 2 ** (attempt - 2);
      const delay = backoff + Math.floor(runtime.random() * backoff);
      if (remaining() - delay < MIN_ATTEMPT_MS) break; // no time for the retry: keep the last failure
      await runtime.sleep(delay);
    }
    const left = remaining();
    if (left < MIN_ATTEMPT_MS) {
      lastFailure = deadlineFailure(req.safeTarget);
      break;
    }
    tries = attempt;
    const timeoutMs = Math.min(req.timeoutMs, left);
    const result = await attemptOnce(req, runtime, timeoutMs, timeoutMs < req.timeoutMs);
    let failure: ProviderFailure | null;
    if (result.ok) {
      failure = result.exchange.status >= 500 ? classifyHttpStatus(result.exchange.status, req.safeTarget) : null;
      if (!failure) return { ok: true, exchange: result.exchange, tries };
    } else {
      failure = result.failure;
    }
    lastFailure = failure;
    if (!TRANSIENT_FAILURES.includes(failure.kind)) break;
  }
  return { ok: false, failure: lastFailure ?? deadlineFailure(req.safeTarget), tries };
}
