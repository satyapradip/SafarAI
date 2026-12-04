import { describe, it, expect, vi, afterEach } from 'vitest';
import { ApiError, NETWORK_ERROR_MESSAGE, apiClient } from './api-client';

// R1-F: a non-JSON error response (proxy error page, framework stack trace) must never reach the
// user-facing message of the thrown error. Exercised through the real apiClient with a mocked fetch.

const RAW_BODY =
  '<html><body><h1>502 Bad Gateway</h1><pre>Error: connect ECONNREFUSED 10.0.0.5:5432 at /srv/app/node_modules/pg/lib/client.js:132 password=hunter2</pre></body></html>';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiClient: non-JSON error responses', () => {
  it.each([500, 502, 503, 404])('HTTP %i with an HTML body throws a generic message with no body content', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(RAW_BODY, { status, headers: { 'Content-Type': 'text/html' } })));

    const err = await apiClient('/stations').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'SERVER_ERROR', statusCode: status });
    const message = (err as ApiError).message;
    expect(message).toBe(`The server could not complete the request (HTTP ${status}). Please try again.`);
    for (const fragment of ['<html', 'Bad Gateway', 'ECONNREFUSED', '10.0.0.5', 'node_modules', 'hunter2', 'client.js']) {
      expect(message).not.toContain(fragment);
    }
    expect((err as ApiError).details).toBeUndefined();
  });

  it('a JSON error envelope still surfaces the API\'s own (sanitized) message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Charging station not found' } }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    await expect(apiClient('/stations/x')).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404, message: 'Charging station not found' });
  });
});

describe('apiClient: no HTTP response at all', () => {
  it.each(['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.'])(
    'a fetch rejection (%s) becomes NETWORK_ERROR with one readable message',
    async (raw) => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError(raw); }));
      const err = await apiClient('/auth/login', { method: 'POST' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect(err).toMatchObject({ code: 'NETWORK_ERROR', statusCode: 0, message: NETWORK_ERROR_MESSAGE });
      expect((err as ApiError).message).not.toContain(raw);
    }
  );
});
