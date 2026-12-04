import { ApiError } from './api-client';

/**
 * Query retry policy (DEC-064). Only a failure that may be transient is retried, once: no HTTP response
 * (statusCode 0, NETWORK_ERROR) or a server error (5xx). A 4xx answer is final — retrying an expired trip
 * session (404) or a validation error (400) only repeats the same request (browser QA found every 404 on
 * `GET /trips/intent/:id` sent twice). Any other error (thrown by page code) is not retried either.
 */
export const MAX_QUERY_RETRIES = 1;

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false;
  if (!(error instanceof ApiError)) return false;
  return error.statusCode === 0 || error.statusCode >= 500;
}
