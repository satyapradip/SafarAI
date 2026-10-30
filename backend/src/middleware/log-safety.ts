import { EventEmitter } from 'node:events';

/**
 * Log safety (Phase 2): what may reach a log line. The app logger (error.middleware.ts) applies
 * `redactLogObject` to every logged object and to child-logger bindings, and `scrubLogText` to every
 * message string. A backstop: code should not log credentials, session ids or coordinates in the first
 * place.
 */

export const LOG_REDACTED = '[REDACTED]';
const MAX_LOG_DEPTH = 10;

/**
 * Keys whose values never reach a log line, compared lower-case with `-` and `_` removed (so `apiKey`,
 * `api_key` and `x-api-key` all match). Any key ending in one of `SENSITIVE_KEY_SUFFIXES` matches too.
 */
const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'password',
  'passwd',
  'pwd',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'jwt',
  'bearer',
  'apikey',
  'xapikey',
  'xgoogapikey',
  'appid',
  'authorization',
  'proxyauthorization',
  'cookie',
  'setcookie',
  'secret',
  'clientsecret',
  'jwtsecret',
  'jwtrefreshsecret',
  'privatekey',
  'accesskey',
  'secretaccesskey',
  'databaseurl',
  'directurl',
  'redisurl',
  'connectionstring',
  // A trip-intent session id grants read access to a guest's trip (services/trip-access.service.ts).
  'sessionid',
]);
const SENSITIVE_KEY_SUFFIXES = ['token', 'secret', 'password', 'apikey'];

export function isSensitiveLogKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[-_]/g, '');
  return SENSITIVE_KEYS.has(normalized) || SENSITIVE_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

/**
 * Narrow text rules, each for one known leak shape, so ordinary diagnostic text is left alone:
 * - a URL query string, which carries provider keys (`key`, `appid`) and traveler coordinates. Node's fetch
 *   echoes the full URL when it cannot parse it (`Failed to parse URL from …`);
 * - a `key=value` credential in free text (a libpq-style DSN: `host=… password=…`), credential key names only;
 * - a Bearer token or a JWT;
 * - a trip-intent session id (also inside Redis keys such as `trip_intent:intent_…`).
 * Credentials in a URL authority are masked by `maskUrlCredentials`, a scanner, not a regex.
 *
 * Every rule runs in linear time (logged text can be attacker-supplied, e.g. a malformed route parameter
 * echoed in an error message): each starts at a literal (`?`, a key name, `Bearer`, `eyJ`, `intent_`) and
 * its repeated classes either have no suffix to backtrack for or stop at a character the class excludes.
 * The JWT rule starts only where a token run starts (the lookbehind), so a long run of token characters is
 * scanned once, not once per `eyJ` inside it.
 */
const TEXT_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\?[^\s'"`?#]*=[^\s'"`#]*/g, `?${LOG_REDACTED}`],
  [/\b(password|passwd|pwd|secret|token|access_token|refresh_token|api_?key|appid)=[^\s&'"`;,]+/gi, `$1=${LOG_REDACTED}`],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${LOG_REDACTED}`],
  [/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, LOG_REDACTED],
  [/\bintent_[A-Za-z0-9-]+/g, `intent_${LOG_REDACTED}`],
];

/** Longest text masked and logged as-is; longer text is cut (`truncateForLog`). Stacks rarely exceed 4 KB. */
export const MAX_LOG_TEXT_LENGTH = 8192;
/** A URL scheme is at most this long here (`postgresql`, `rediss`, `https`); the backward scan stops there. */
const MAX_SCHEME_LENGTH = 32;

const isLetterCode = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const isSchemeCode = (c: number): boolean => isLetterCode(c) || (c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46;
/** The end of a URL authority: `/`, `?`, `#`, a quote, a backtick, whitespace or a control character. */
const endsAuthority = (c: number): boolean =>
  c <= 32 || c === 47 || c === 63 || c === 35 || c === 34 || c === 39 || c === 96;

/**
 * `text` with the user-info of every `scheme://user:password@host` replaced by `[REDACTED]`. One forward
 * pass: each `://` is found with `indexOf`, its scheme checked by a backward scan of at most
 * `MAX_SCHEME_LENGTH` characters, and its authority scanned up to its end, which is a `/` and so precedes
 * any later `://`. Every character is visited a bounded number of times, whatever the input.
 */
export function maskUrlCredentials(text: string): string {
  let out = '';
  let copiedTo = 0;
  let from = 0;
  for (;;) {
    const separator = text.indexOf('://', from);
    if (separator === -1) break;
    const authorityStart = separator + 3;
    // A scheme directly before `://`: scheme characters, at least one a letter.
    let hasLetter = false;
    for (let k = separator - 1; k >= 0 && separator - k <= MAX_SCHEME_LENGTH && isSchemeCode(text.charCodeAt(k)); k--) {
      if (isLetterCode(text.charCodeAt(k))) hasLetter = true;
    }
    let end = authorityStart;
    let lastAt = -1;
    while (end < text.length && !endsAuthority(text.charCodeAt(end))) {
      if (text.charCodeAt(end) === 64) lastAt = end;
      end += 1;
    }
    if (hasLetter && lastAt !== -1) {
      out += text.slice(copiedTo, authorityStart) + LOG_REDACTED;
      copiedTo = lastAt; // keeps the `@`
    }
    // The next `://` may start at the authority's last character (`host://…`), never earlier.
    from = Math.max(authorityStart, end - 1);
  }
  return copiedTo === 0 ? text : out + text.slice(copiedTo);
}

/**
 * `text` cut to `MAX_LOG_TEXT_LENGTH`, minus any partial token at the cut (a credential split by the cut
 * could otherwise escape the rules above, e.g. a URL authority before its `@`), with the number of
 * characters dropped appended. Linear: the partial token is found by a backward scan to whitespace.
 */
function truncateForLog(text: string): string {
  if (text.length <= MAX_LOG_TEXT_LENGTH) return text;
  let keep = MAX_LOG_TEXT_LENGTH;
  while (keep > 0 && text.charCodeAt(keep - 1) > 32) keep -= 1;
  return `${text.slice(0, keep)}…[truncated ${text.length - keep} chars]`;
}

/** `text` with every rule applied, at any length. Linear time; `scrubLogText` also bounds the length. */
export function maskSensitiveText(text: string): string {
  let out = maskUrlCredentials(text);
  for (const [pattern, replacement] of TEXT_RULES) out = out.replace(pattern, replacement);
  return out;
}

/** `text` safe to log: cut to `MAX_LOG_TEXT_LENGTH` (`truncateForLog`), then masked (`maskSensitiveText`). */
export function scrubLogText(text: string): string {
  return maskSensitiveText(truncateForLog(text));
}

/**
 * Top-level keys whose non-plain values (an HTTP request or response) are left for the logger's own
 * serializers, which reduce them to method, path and status. They are never traversed: they are large and
 * circular, and their headers carry cookies and tokens.
 */
const SERIALIZED_TOP_LEVEL_KEYS: ReadonlySet<string> = new Set(['req', 'res']);

/** Prisma error fields that are safe to log. The message is not: it can render the call's argument values. */
const PRISMA_SAFE_FIELDS = ['code', 'clientVersion', 'errorCode', 'batchRequestIdx'];
const PRISMA_SAFE_META_FIELDS = ['target', 'modelName', 'field_name'];

const isPlainObject = (v: object): boolean => {
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

const isPrismaError = (err: Error): boolean => err.name.startsWith('PrismaClient');

/**
 * Sets an own, enumerable field. Plain assignment is not enough on an Error copy: some error classes
 * (ioredis' ReplyError) define `name` as a getter-only property on their prototype, so assigning it throws.
 */
const setField = (target: object, key: string, value: unknown): void => {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
};

/** An empty object with `err`'s prototype (so the error serializer reports its class) and these fields. */
const errorShell = (err: Error, fields: Record<string, unknown>): Record<string, unknown> => {
  const out = Object.create(Object.getPrototypeOf(err)) as Record<string, unknown>;
  for (const [key, value] of Object.entries(fields)) setField(out, key, value);
  return out;
};

/** The stack's frame lines only, under a new first line: the original first line repeats the message. */
const stackFramesUnder = (header: string, stack: unknown): string =>
  [header, ...(typeof stack === 'string' ? stack.split('\n').filter((line) => /^\s+at /.test(line)) : [])].join('\n');

/** A Prisma error reduced to its code, target and client version; the message and stack header are replaced. */
function prismaErrorCopy(err: Error): Record<string, unknown> {
  const fields = err as unknown as Record<string, unknown>;
  const code = typeof fields.code === 'string' ? fields.code : typeof fields.errorCode === 'string' ? fields.errorCode : undefined;
  const message = `${err.name}${code ? ` ${code}` : ''} (details withheld from logs)`;
  const out = errorShell(err, { name: err.name, message, stack: stackFramesUnder(`${err.name}: ${message}`, err.stack) });
  for (const key of PRISMA_SAFE_FIELDS) {
    if (fields[key] !== undefined) setField(out, key, fields[key]);
  }
  const meta = fields.meta;
  if (meta && typeof meta === 'object') {
    const safeMeta: Record<string, unknown> = {};
    for (const key of PRISMA_SAFE_META_FIELDS) {
      const value = (meta as Record<string, unknown>)[key];
      if (typeof value === 'string' || (Array.isArray(value) && value.every((item) => typeof item === 'string'))) {
        safeMeta[key] = value;
      }
    }
    setField(out, 'meta', safeMeta);
  }
  return out;
}

/**
 * A copy of a log object that is safe to write, at any depth and inside arrays. The input is never mutated.
 * - Values under a sensitive key (`isSensitiveLogKey`) are replaced by `[REDACTED]`.
 * - Strings, error messages and stacks pass through `scrubLogText`.
 * - An Error keeps its prototype, name, (scrubbed) message, stack, cause and AggregateError members, so
 *   pino's error serializer still reports it. A Redis error's `command` keeps its name only: ioredis puts
 *   the command's arguments (keys holding session ids, values holding trip data) there. A Prisma error is
 *   reduced to `prismaErrorCopy`.
 * - Map becomes an object of its entries, Set an array, URL its origin and path (no credentials or query),
 *   an object with `toJSON` its JSON form; other class instances are copied by their own enumerable fields.
 * - Date, Buffer and binary views pass through. An HTTP request or response under the top-level `req` or
 *   `res` key passes through to its serializer; any other event emitter (a socket, a stream) is logged
 *   as its class name only and never traversed.
 * Cycles and objects deeper than `MAX_LOG_DEPTH` are truncated.
 */
export function redactLogObject<T>(value: T): T {
  // Only the objects on the current path: a real cycle is cut, but an object referenced twice from
  // different places (not a cycle) is logged both times.
  const ancestors = new Set<object>();

  const copyFields = (source: object, out: Record<string, unknown>, depth: number, isError: boolean): void => {
    for (const key of Object.keys(source)) {
      const child = (source as Record<string, unknown>)[key];
      if (isSensitiveLogKey(key)) {
        setField(out, key, LOG_REDACTED);
      } else if (isError && key === 'command' && child !== null && typeof child === 'object') {
        const name = (child as { name?: unknown }).name;
        setField(out, key, { name: typeof name === 'string' ? name : undefined });
      } else if (
        depth === 0 &&
        SERIALIZED_TOP_LEVEL_KEYS.has(key) &&
        child !== null &&
        typeof child === 'object' &&
        !Array.isArray(child) &&
        !isPlainObject(child)
      ) {
        setField(out, key, child);
      } else {
        setField(out, key, visit(child, depth + 1));
      }
    }
  };

  const visit = (v: unknown, depth: number): unknown => {
    if (typeof v === 'string') return scrubLogText(v);
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof Date || Buffer.isBuffer(v) || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
    if (v instanceof EventEmitter) return `[${v.constructor?.name || 'EventEmitter'}]`;
    if (v instanceof URL) return scrubLogText(`${v.origin}${v.pathname}`);
    if (v instanceof URLSearchParams) return LOG_REDACTED;
    if (ancestors.has(v) || depth > MAX_LOG_DEPTH) return '[Truncated]';
    ancestors.add(v);
    try {
      if (Array.isArray(v)) return v.map((item) => visit(item, depth + 1));
      if (v instanceof Set) return [...v].map((item) => visit(item, depth + 1));
      if (v instanceof Map) {
        const entries: Record<string, unknown> = {};
        for (const [key, item] of v) entries[String(key)] = item;
        const out: Record<string, unknown> = {};
        copyFields(entries, out, depth, false);
        return out;
      }
      if (v instanceof Error) {
        if (isPrismaError(v)) return prismaErrorCopy(v);
        const out = errorShell(v, {
          name: v.name,
          message: scrubLogText(v.message),
          stack: typeof v.stack === 'string' ? scrubLogText(v.stack) : v.stack,
        });
        copyFields(v, out, depth, true);
        // Non-enumerable, so Object.keys skips them; pino's error serializer reports both.
        if ('cause' in v && v.cause !== undefined) setField(out, 'cause', visit(v.cause, depth + 1));
        if (v instanceof AggregateError) setField(out, 'errors', visit(v.errors, depth + 1));
        return out;
      }
      // Plain objects too: a copied `toJSON` would make the serializer log its unredacted result.
      if (typeof (v as { toJSON?: unknown }).toJSON === 'function') {
        try {
          return visit((v as { toJSON: () => unknown }).toJSON(), depth + 1);
        } catch {
          return '[Unserializable]';
        }
      }
      const out: Record<string, unknown> = {};
      copyFields(v, out, depth, false);
      return out;
    } finally {
      ancestors.delete(v);
    }
  };
  return visit(value, 0) as T;
}

/**
 * `redactLogObject` for the logger's hooks, failing closed: if redaction throws, the record says so and
 * carries nothing else, rather than the raw object or an exception thrown into the caller (an error
 * handler that throws while logging would lose the response too).
 */
export function redactLogObjectOrPlaceholder(value: Record<string, unknown>): Record<string, unknown> {
  try {
    return redactLogObject(value);
  } catch {
    return { logRedactionFailed: true };
  }
}
