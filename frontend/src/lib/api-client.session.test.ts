import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Access-token refresh races in the API client (DEC-068). Each test loads a fresh module (the token store is
 * module state) and replaces `fetch` with a scripted fake; nothing leaves the process.
 */

type Api = typeof import('./api-client');

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let api: Api;
let fetchMock: ReturnType<typeof vi.fn>;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), auth: new Headers((init as RequestInit)?.headers).get('Authorization') }));
const refreshCalls = () => calls().filter((c) => c.url.endsWith('/auth/refresh'));

beforeEach(async () => {
  vi.resetModules();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  api = await import('./api-client');
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** A refresh response that resolves only when released (models a slow network). */
function deferredRefresh(token: string) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  return {
    release: () => release(),
    respond: async () => {
      await gate;
      return json(200, { success: true, data: { accessToken: token } });
    },
  };
}

describe('refresh is one request for the whole page', () => {
  it('simultaneous refreshSession calls share one rotation', async () => {
    const slow = deferredRefresh('new');
    fetchMock.mockImplementation(() => slow.respond());
    const all = Promise.all([api.refreshSession(), api.refreshSession(), api.refreshSession()]);
    slow.release();
    const results = await all;
    expect(results.map((r) => r.accessToken)).toEqual(['new', 'new', 'new']);
    expect(refreshCalls()).toHaveLength(1);
    expect(api.getAccessToken()).toBe('new');
  });

  it('simultaneous 401s from API calls trigger one refresh and each retries with the new token', async () => {
    api.setAccessToken('old');
    const slow = deferredRefresh('new');
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return slow.respond();
      const auth = new Headers(init.headers).get('Authorization');
      return auth === 'Bearer new' ? json(200, { success: true, data: { ok: true } }) : json(401, { success: false, error: { code: 'UNAUTHORIZED' } });
    });
    const requests = Promise.all([api.apiClient('/trips/a/live'), api.apiClient('/trips/b/live')]);
    await new Promise((r) => setTimeout(r, 0));
    slow.release();
    await expect(requests).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(refreshCalls()).toHaveLength(1);
  });

  it('bounds hold history and reconciliation independently of a stalled shared refresh', async () => {
    const { listChargingHolds } = await import('./charging-holds');
    const slow = deferredRefresh('new');
    let startRefresh!: () => void;
    const refreshing = new Promise<void>((resolve) => { startRefresh = resolve; });
    let historyReads = 0;
    api.setAccessToken('old');
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        startRefresh();
        return slow.respond();
      }
      if (url.endsWith('/bookings/my')) historyReads++;
      const auth = new Headers(init.headers).get('Authorization');
      if (auth !== 'Bearer new') return json(401, { success: false });
      return json(200, { success: true, data: url.endsWith('/bookings/my') ? [{ userId: 'owner' }] : { ok: true } });
    });

    const deadline = vi.spyOn(AbortSignal, 'timeout').mockImplementation((milliseconds) => {
      expect(milliseconds).toBe(10_000);
      return deadlineSignal.signal;
    });
    const deadlineSignal = new AbortController();
    try {
      const history = listChargingHolds('owner', new AbortController().signal);
      const failure = expect(history).rejects.toMatchObject({ code: 'NETWORK_ERROR', statusCode: 0 });
      await refreshing;
      const anotherConsumer = api.apiClient('/trips/current');
      const reconciliationSignal = new AbortController();
      const reconciliation = listChargingHolds('owner', reconciliationSignal.signal);
      const reconciledFailure = expect(reconciliation).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
      await vi.waitFor(() => expect(historyReads).toBe(2));
      reconciliationSignal.abort();
      await reconciledFailure;
      deadlineSignal.abort();
      await failure;

      deadline.mockRestore();
      const retry = listChargingHolds('owner', new AbortController().signal);
      slow.release();
      await expect(anotherConsumer).resolves.toEqual({ ok: true });
      await expect(retry).resolves.toEqual([{ userId: 'owner' }]);
      expect(refreshCalls()).toHaveLength(1);
      expect(historyReads).toBe(4); // Two aborted reads and one fresh GET plus its authenticated retry.
    } finally {
      slow.release();
      deadline.mockRestore();
    }
  });

  it('closes a timed-out DELETE auth retry while an unrelated caller can still use the refresh', async () => {
    const slow = deferredRefresh('new');
    const retryWindow = new AbortController();
    let started!: () => void;
    const refreshing = new Promise<void>((resolve) => { started = resolve; });
    api.setAccessToken('old');
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        started();
        return slow.respond();
      }
      const auth = new Headers(init.headers).get('Authorization');
      return auth === 'Bearer new'
        ? json(200, { success: true, data: { ok: true } })
        : json(401, { success: false, error: { code: 'UNAUTHORIZED' } });
    });

    try {
      const deletion = api.apiClient('/stations/bookings/hold', {
        method: 'DELETE', authorizationRetrySignal: retryWindow.signal,
      });
      const denied = expect(deletion).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      await refreshing;
      const other = api.apiClient('/trips/current');
      retryWindow.abort();
      await denied;
      slow.release();
      await expect(other).resolves.toEqual({ ok: true });
      expect(calls().filter(({ url }) => url.endsWith('/bookings/hold'))).toHaveLength(1);
      expect(refreshCalls()).toHaveLength(1);
    } finally {
      slow.release();
    }
  });

  it('a 401 for a token that was already rotated retries with the current token without another rotation', async () => {
    api.setAccessToken('old');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      const auth = new Headers(init.headers).get('Authorization');
      if (url.includes('/trips/slow')) {
        if (auth === 'Bearer old') {
          await gate; // the response arrives after the rotation below
          return json(401, { success: false, error: { code: 'UNAUTHORIZED' } });
        }
        return json(200, { success: true, data: { ok: 'retried' } });
      }
      return json(500, {});
    });
    const pending = api.apiClient('/trips/slow');
    api.setAccessToken('rotated'); // another caller refreshed meanwhile
    release();
    await expect(pending).resolves.toEqual({ ok: 'retried' });
    expect(refreshCalls()).toHaveLength(0);
  });
});

describe('sign-out during a refresh or reconnect', () => {
  it('keeps the sign-out barrier in this document when storage reads succeed but writes fail', async () => {
    vi.stubGlobal('window', { localStorage: {
      getItem: () => null,
      setItem: () => { throw new Error('Storage quota exceeded'); },
      removeItem: () => undefined,
    } });
    api.setSignOutState('pending');
    await expect(api.refreshSession()).rejects.toThrow(api.SESSION_ENDED);
    expect(fetchMock).not.toHaveBeenCalled();
    api.setSignOutState(null);
    expect(api.signOutState()).toBeNull();
  });

  it('honors a later sign-out in another tab after a local storage removal failed', async () => {
    vi.stubGlobal('window', { localStorage: {
      getItem: () => 'pending',
      removeItem: () => { throw new Error('Storage unavailable'); },
    } });
    api.setSignOutState(null);
    expect(api.observeSignOutState('pending')).toBe('pending');
    await expect(api.refreshSession()).rejects.toThrow(api.SESSION_ENDED);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not send a queued cross-tab refresh after sign-out', async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    vi.stubGlobal('window', { navigator: { locks: {
      request: (_name: string, _options: unknown, callback: () => Promise<unknown>) => {
        return gate.then(callback);
      },
    } } });
    const pending = api.refreshSession();
    api.endSession();
    release();
    await expect(pending).rejects.toThrow(api.SESSION_ENDED);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses silent cookie restore after failed logout, including across a document reload', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    } });
    api.setSignOutState('pending');
    fetchMock.mockRejectedValueOnce(new TypeError('Offline'));
    await expect(api.apiClient('/auth/logout', { method: 'POST' })).rejects.toBeTruthy();
    vi.resetModules();
    const reopened = await import('./api-client');
    await expect(reopened.refreshSession()).rejects.toThrow(reopened.SESSION_ENDED);
    expect(refreshCalls()).toHaveLength(0);
    reopened.setSignOutState(null);
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { accessToken: 'new-session' } }));
    await expect(reopened.refreshSession()).resolves.toMatchObject({ accessToken: 'new-session' });
  });
  it.each([200, 401])('drops an old account response (%s) after a newer login', async (status) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    api.setAccessToken('first-account');
    fetchMock.mockImplementationOnce(async () => {
      await gate;
      return json(status, { success: true, data: { from: 'first account' } });
    }).mockResolvedValueOnce(json(200, { success: true, data: { from: 'second account' } }));

    const oldRequest = api.apiClient('/trips/private');
    const dropped = expect(oldRequest).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    api.endSession();
    api.setAccessToken('second-account');
    release();
    await dropped;
    expect(calls()).toHaveLength(1);
    await expect(api.apiClient('/trips/private')).resolves.toEqual({ from: 'second account' });
    expect(calls().map(({ auth }) => auth)).toEqual(['Bearer first-account', 'Bearer second-account']);
  });

  it('starts a new account refresh independently of an ended account refresh', async () => {
    const slow = deferredRefresh('old-rotation');
    fetchMock.mockImplementationOnce(() => slow.respond()).mockResolvedValueOnce(
      json(200, { success: true, data: { accessToken: 'new-rotation' } })
    );
    const old = api.refreshSession();
    const discarded = expect(old).rejects.toThrow(api.SESSION_ENDED);
    api.endSession();
    await expect(api.refreshSession()).resolves.toMatchObject({ accessToken: 'new-rotation' });
    slow.release();
    await discarded;
    expect(api.getAccessToken()).toBe('new-rotation');
    expect(refreshCalls()).toHaveLength(2);
  });

  it('a refresh that completes after endSession() does not sign the page back in', async () => {
    api.setAccessToken('old');
    const slow = deferredRefresh('resurrected');
    fetchMock.mockImplementation(() => slow.respond());
    const listener = vi.fn();
    api.subscribeAccessToken(listener);
    const refreshing = api.refreshSession();
    api.endSession();
    slow.release();
    await expect(refreshing).rejects.toThrow(api.SESSION_ENDED);
    expect(api.getAccessToken()).toBeNull();
    expect(listener.mock.calls.map(([t]) => t)).toEqual([null]); // the socket saw only the sign-out
  });

  it('a failed refresh from an ended session never clears a newer sign-in', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchMock.mockImplementation(async () => {
      await gate;
      return json(401, {});
    });
    const refreshing = api.refreshSession();
    api.endSession();
    api.setAccessToken('signed-in-again');
    release();
    await expect(refreshing).rejects.toThrow();
    expect(api.getAccessToken()).toBe('signed-in-again');
  });

  it('never refreshes or repeats an unsuccessful registration request', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { success: false, error: { message: 'Request declined' } }));
    await expect(api.apiClient('/auth/register', { method: 'POST' })).rejects.toMatchObject({ statusCode: 401 });
    expect(calls().map(call => call.url)).toEqual([expect.stringMatching(/\/auth\/register$/)]);
  });
  it('the sign-out request never triggers a refresh, even when it answers 401', async () => {
    fetchMock.mockResolvedValue(json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'x' } }));
    await expect(api.apiClient('/auth/logout', { method: 'POST' })).rejects.toBeTruthy();
    expect(refreshCalls()).toHaveLength(0);
  });

  it('a failed refresh in the current session clears the token (realtime reconnects anonymously)', async () => {
    api.setAccessToken('old');
    fetchMock.mockResolvedValue(json(401, {}));
    await expect(api.refreshSession()).rejects.toThrow();
    expect(api.getAccessToken()).toBeNull();
  });
});

describe('token exposure', () => {
  it('the access token is sent only in the Authorization header, never in a URL', async () => {
    api.setAccessToken('secret-token-value');
    fetchMock.mockResolvedValue(json(200, { success: true, data: {} }));
    await api.apiClient('/trips/x/live');
    expect(calls()[0].auth).toBe('Bearer secret-token-value');
    expect(calls().some((c) => c.url.includes('secret-token-value'))).toBe(false);
  });
});
