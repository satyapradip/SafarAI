import { describe, it, expect } from 'vitest';
import { Writable } from 'node:stream';
import { createLogger } from './error.middleware.js';
import { LOG_REDACTED, MAX_LOG_TEXT_LENGTH, maskSensitiveText, maskUrlCredentials, scrubLogText } from './log-safety.js';
import { DUMMY_JWT, credentialUrl, keyValue } from './__fixtures__/dummy-credentials.js';

// Phase 2 (adversarial review H1): log text can be attacker-supplied (a malformed route parameter echoed in
// an error message), so masking must take linear time. The previous URL-credential regex backtracked
// quadratically on dotted or hyphenated text: ~150 ms for 16 KB and ~2.4 s for 64 KB, blocking the event
// loop. Inputs below are dummies.
//
// The timing bounds are deliberately generous. The proof of linear work is the 1 MB case: a quadratic
// matcher needs minutes for it (the old regex: ~2.4 s × 16² ≈ 10 min), a linear one milliseconds, so a
// bound of seconds separates the two on any CI machine without being sensitive to its speed.

const ONE_MB = 1024 * 1024;
const repeatTo = (unit: string, length: number) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);

/** Milliseconds `fn` takes. */
function timed(fn: () => void): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

/** A logger configured like the app logger, writing JSON lines to memory. */
function memoryLogger() {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      cb();
    },
  });
  return { log: createLogger(sink), records: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>), text: () => lines.join('\n') };
}

describe('log text masking takes linear time (H1)', () => {
  // Shapes that make a backtracking matcher retry from many start positions.
  const PATHOLOGICAL: Array<[string, string]> = [
    ['dotted', 'a.'],
    ['hyphenated', 'a-'],
    ['dotted scheme-like', 'a.b+c-'],
    ['repeated separators', '://'],
    ['scheme without authority end', 'ab://x'],
    ['JWT-like runs (hyphen)', 'eyJaaaaa-'],
    ['JWT-like runs (dot)', 'eyJaaaaa.'],
    ['query-like', '?a'],
    ['Bearer without token', 'Bearer   '],
    ['key=value-like', keyValue('password', 'x')],
    ['intent-like', 'intent_a-'],
  ];

  it.each(PATHOLOGICAL)('masks 1 MB of %s text in bounded time', (_label, unit) => {
    const input = repeatTo(unit, ONE_MB);
    expect(timed(() => maskSensitiveText(input))).toBeLessThan(3000);
  });

  it.each([
    ['16 KB dotted', repeatTo('a.', 16 * 1024)],
    ['64 KB dotted', repeatTo('a.', 64 * 1024)],
    ['64 KB hyphenated', repeatTo('a-', 64 * 1024)],
    ['64 KB mixed with a decode-error prefix', `Failed to decode param '%ZZ${repeatTo('a.b-', 64 * 1024)}'`],
  ])('scrubs %s within bounds and cuts it to the log limit', (_label, input) => {
    let out = '';
    expect(timed(() => (out = scrubLogText(input)))).toBeLessThan(1000);
    expect(out.length).toBeLessThanOrEqual(MAX_LOG_TEXT_LENGTH + 40);
    expect(out).toMatch(/…\[truncated \d+ chars\]$/);
  });

  it('a logged error with a 64 KB attacker-shaped message has its message and stack bounded and masked', () => {
    const mem = memoryLogger();
    const err = new Error(`Failed to decode param '%ZZ${repeatTo('a.', 64 * 1024)}' for ${credentialUrl('https', 'dummy', 'DUMMY_PW', 'db.example.test')}`);
    expect(timed(() => mem.log.error({ err }, 'decode failure'))).toBeLessThan(1000);
    const loggedErr = mem.records()[0].err as { message: string; stack: string };
    expect(loggedErr.message.length).toBeLessThanOrEqual(MAX_LOG_TEXT_LENGTH + 40);
    expect(loggedErr.stack.length).toBeLessThanOrEqual(MAX_LOG_TEXT_LENGTH + 40);
    expect(loggedErr.message).toMatch(/^Failed to decode param …\[truncated \d+ chars\]$/);
    expect(mem.text()).not.toContain('DUMMY_PW');
  });

  it('never leaves part of a credential at the cut', () => {
    const filler = 'x '.repeat((MAX_LOG_TEXT_LENGTH - 12) / 2); // the cut falls inside the URL below
    const out = scrubLogText(`${filler}${credentialUrl('https', 'dummy-user', 'DUMMY_CUT_PW', 'db.example.test/app')}`);
    expect(out).not.toContain('https://du');
    expect(out).not.toContain('DUMMY_CUT');
    expect(out).toMatch(/…\[truncated \d+ chars\]$/);
  });

  it('leaves text up to the limit untouched apart from masking', () => {
    const text = `${'diagnostic '.repeat(100)}connect ECONNREFUSED 127.0.0.1:5432`;
    expect(scrubLogText(text)).toBe(text);
  });
});

describe('URL credential masking (scanner)', () => {
  it.each([
    [credentialUrl('https', 'dummy-user', 'DUMMY_PW', 'api.example.test/v1'), `https://${LOG_REDACTED}@api.example.test/v1`],
    [credentialUrl('postgresql', 'app', 'DUMMY_PW', 'db.example.test:5432/app?sslmode=require'), `postgresql://${LOG_REDACTED}@db.example.test:5432/app?sslmode=require`],
    [credentialUrl('redis', '', 'DUMMY_PW', 'cache.example.test:6379'), `redis://${LOG_REDACTED}@cache.example.test:6379`],
    [credentialUrl('rediss', 'user', 'DUMMY_PW', 'cache.example.test'), `rediss://${LOG_REDACTED}@cache.example.test`],
    // An unencoded `@` or `:` in the password: everything up to the last `@` of the authority.
    [credentialUrl('postgresql', 'app', 'pa:ss@DUMMY', 'db.example.test/app'), `postgresql://${LOG_REDACTED}@db.example.test/app`],
    [
      `two: ${credentialUrl('https', 'a', 'DUMMY_1', 'h1.test/x')} and ${credentialUrl('ftp', 'b', 'DUMMY_2', 'h2.test')}`,
      `two: https://${LOG_REDACTED}@h1.test/x and ftp://${LOG_REDACTED}@h2.test`,
    ],
    [`quoted "${credentialUrl('https', 'u', 'DUMMY_PW', 'h.test')}"`, `quoted "https://${LOG_REDACTED}@h.test"`],
    [`UPPER ${credentialUrl('HTTPS', 'U', 'DUMMY_PW', 'H.TEST')}`, `UPPER HTTPS://${LOG_REDACTED}@H.TEST`],
  ])('masks %s', (input, expected) => {
    expect(maskUrlCredentials(input)).toBe(expected);
    expect(scrubLogText(input)).not.toMatch(/DUMMY/);
  });

  it.each([
    'https://api.example.test/v1/users/dummy@example.test', // `@` in the path, not the authority
    'https://api.example.test?email=dummy@example.test', // `@` in the query (the query rule masks it)
    'https://api.example.test#frag@x',
    'https://dummy-user:password-without-at', // no `@`: not a credential form
    credentialUrl('', 'user', 'pw', 'host.test'), // no scheme
    credentialUrl('1234', 'user', 'pw', 'host.test'), // a scheme needs a letter
    'see dummy@example.test for details',
    'ratio 3:1 at 10:30',
  ])('leaves %s without user-info masking', (input) => {
    expect(maskUrlCredentials(input)).toBe(input);
  });

  it('keeps the other rules working alongside the scanner', () => {
    expect(scrubLogText(`Authorization: Bearer DUMMY_BEARER`)).toBe(`Authorization: Bearer ${LOG_REDACTED}`);
    expect(scrubLogText(`token ${DUMMY_JWT} rejected`)).toBe(`token ${LOG_REDACTED} rejected`);
    expect(scrubLogText(`GET https://p.example.test/v1/forecast?lat=19.07&appid=DUMMY_KEY failed`)).toBe(
      `GET https://p.example.test/v1/forecast?${LOG_REDACTED} failed`
    );
    expect(scrubLogText('WRONGTYPE trip_intent:intent_0d0d0d0d-0000-4000-8000-00000000d001')).toBe(`WRONGTYPE trip_intent:intent_${LOG_REDACTED}`);
    expect(scrubLogText(`host=db ${keyValue('password', 'DUMMY_PW')} sslmode=require`)).toBe(`host=db password=${LOG_REDACTED} sslmode=require`);
  });
});
