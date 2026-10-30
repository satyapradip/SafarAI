/**
 * Provider failures as logs record them (Phase 2). A raw provider error is never logged: Node's fetch
 * echoes the full request URL when it cannot parse it (query-string keys and traveler coordinates), and
 * error text from a parser or an upstream body can carry payload values. A log records the provider, the
 * error class, a system error code, an HTTP status and, only for `ProviderError`, the reason SafarAI wrote.
 */

/**
 * A provider failure whose message SafarAI wrote: it names the problem (an HTTP status, a validation
 * failure) and never contains a URL, a credential or payload values. Only this message is logged.
 */
export class ProviderError extends Error {
  constructor(
    public readonly provider: string,
    message: string,
    public readonly httpStatus?: number
  ) {
    super(message);
    this.name = 'ProviderError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface ProviderFailureLogFields {
  provider: string;
  errorClass: string;
  errorCode?: string;
  httpStatus?: number;
  reason?: string;
}

/** A Node system error code (`ECONNREFUSED`, `UND_ERR_CONNECT_TIMEOUT`): a fixed token, never request data. */
const SYSTEM_ERROR_CODE = /^[A-Z][A-Z0-9_]{1,63}$/;

const systemErrorCode = (value: unknown): string | undefined => {
  const code = value && typeof value === 'object' ? (value as { code?: unknown }).code : undefined;
  return typeof code === 'string' && SYSTEM_ERROR_CODE.test(code) ? code : undefined;
};

/** Safe, structured facts about a provider failure for a log line; see the module comment. */
export function providerFailureLogFields(provider: string, err: unknown): ProviderFailureLogFields {
  const fields: ProviderFailureLogFields = {
    provider,
    errorClass: err instanceof Error ? err.name : typeof err,
  };
  // fetch reports network failures as `TypeError: fetch failed` with the system error as its cause.
  const code = systemErrorCode(err) ?? (err instanceof Error ? systemErrorCode(err.cause) : undefined);
  if (code) fields.errorCode = code;
  if (err instanceof ProviderError) {
    fields.reason = err.message;
    if (err.httpStatus !== undefined) fields.httpStatus = err.httpStatus;
  }
  return fields;
}
