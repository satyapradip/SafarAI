import { describe, it, expect } from 'vitest';
import { requestWithRetry } from './http.js';
import { FAR_DEADLINE, NOW, abortError, networkError, scriptedRuntime, type ScriptedReply } from './__fixtures__/routing.js';

const request = (deadlineAt: number) => ({
  url: 'https://provider.test/route?api_key=SECRET',
  init: {},
  timeoutMs: 1000,
  deadlineAt,
  safeTarget: 'Test provider',
});

const run = (script: ScriptedReply[]) => {
  const scripted = scriptedRuntime(script);
  const result = requestWithRetry(request(FAR_DEADLINE), scripted.runtime);
  return { scripted, result };
};

describe('requestWithRetry', () => {
  it('returns the exchange with a payload hash on success, without retrying', async () => {
    const { scripted, result } = run([{ status: 200, body: { ok: true } }]);
    const r = await result;
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.exchange.json).toEqual({ ok: true });
    expect(r.exchange.bodyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.tries).toBe(1);
    expect(scripted.calls()).toBe(1);
  });

  it.each([
    ['timeout', { error: abortError() }, 'TIMEOUT'],
    ['network failure', { error: networkError() }, 'NETWORK'],
    ['HTTP 503', { status: 503, body: 'down' }, 'HTTP_5XX'],
  ] as const)('retries a %s once, with backoff and jitter, then reports it', async (_label, reply, kind) => {
    const { scripted, result } = run([reply, reply, reply]);
    const r = await result;
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.failure.kind).toBe(kind);
    expect(r.tries).toBe(2);
    expect(scripted.calls()).toBe(2);
    // 250 ms base + jitter (random 0.5 → +125 ms).
    expect(scripted.sleeps).toEqual([375]);
  });

  it('succeeds on the retry after one transient failure', async () => {
    const { scripted, result } = run([{ error: abortError() }, { status: 200, body: { ok: true } }]);
    const r = await result;
    expect(r.ok && r.tries).toBe(2);
    expect(scripted.calls()).toBe(2);
  });

  it.each([
    [401, 'AUTH'],
    [403, 'AUTH'],
    [429, 'RATE_LIMITED'],
  ] as const)('never retries HTTP %i (%s)', async (status, kind) => {
    const { scripted, result } = run([{ status, body: {} }, { status: 200, body: {} }]);
    const r = await result;
    // Auth and rate-limit statuses are returned as exchanges for the adapter to classify.
    expect(r.ok).toBe(true);
    expect(scripted.calls()).toBe(1);
    expect(scripted.sleeps).toEqual([]);
    if (!r.ok) return;
    const { classifyHttpStatus } = await import('./http.js');
    expect(classifyHttpStatus(r.exchange.status, 'Test provider')?.kind).toBe(kind);
  });

  it('never retries a 4xx or an unparseable body', async () => {
    for (const reply of [{ status: 400, body: {} }, { status: 200, body: '<html>not json' }]) {
      const { scripted, result } = run([reply, { status: 200, body: {} }]);
      await result;
      expect(scripted.calls()).toBe(1);
    }
  });

  it('never puts the request URL (or its key) into failure details', async () => {
    for (const reply of [{ error: networkError() }, { error: abortError() }, { status: 500, body: 'x' }]) {
      const r = await run([reply, reply]).result;
      expect(r.ok).toBe(false);
      if (r.ok) continue;
      expect(r.failure.detail).not.toMatch(/SECRET|api_key|provider\.test|example\.invalid/);
    }
  });

  it('clamps each attempt to the time left before the overall deadline', async () => {
    const scripted = scriptedRuntime([{ status: 200, body: {} }]);
    await requestWithRetry(request(NOW.getTime() + 600), scripted.runtime);
    expect(scripted.timeouts).toEqual([600]);
  });

  it('reports DEADLINE_EXCEEDED when the deadline, not the provider timeout, cuts an attempt short', async () => {
    // Each call takes 5 s; only 700 ms are left.
    const scripted = scriptedRuntime([{ status: 200, body: {} }], NOW, 5000);
    const r = await requestWithRetry(request(NOW.getTime() + 700), scripted.runtime);
    expect(r.ok ? null : r.failure.kind).toBe('DEADLINE_EXCEEDED');
    expect(scripted.calls()).toBe(1);
    // No retry: the deadline has passed.
    expect(scripted.sleeps).toEqual([]);
    expect(scripted.clock()).toBe(NOW.getTime() + 700);
  });

  it('skips the retry when the backoff would overrun the deadline, keeping the real failure', async () => {
    // First attempt times out after its full 1 s; 1.2 s left is not enough for backoff (375 ms) + an attempt.
    const scripted = scriptedRuntime([{ status: 200, body: {} }], NOW, 5000);
    const r = await requestWithRetry(request(NOW.getTime() + 1400), scripted.runtime);
    expect(r.ok ? null : r.failure.kind).toBe('TIMEOUT');
    expect(scripted.calls()).toBe(1);
    expect(scripted.clock()).toBeLessThanOrEqual(NOW.getTime() + 1400);
  });

  it('starts no attempt at all once the deadline has passed', async () => {
    const scripted = scriptedRuntime([{ status: 200, body: {} }]);
    const r = await requestWithRetry(request(NOW.getTime() - 1), scripted.runtime);
    expect(r).toMatchObject({ ok: false, tries: 0, failure: { kind: 'DEADLINE_EXCEEDED' } });
    expect(scripted.calls()).toBe(0);
  });
});
