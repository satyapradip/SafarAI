import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Keep provider URLs, credentials and exact query points out of error messages and log keys.
const pending = new Map<string, Promise<unknown>>();
const cached = new Map<string, { until: number; data: unknown }>();
export async function coalesce<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T> {
  const id = createHash('sha256').update(key).digest('hex');
  const hit = cached.get(id);
  if (hit && hit.until > Date.now()) return hit.data as T;
  if (pending.has(id)) return pending.get(id) as Promise<T>;
  if (pending.size >= 48) throw new Error('Discovery busy');
  const promise = fetcher()
    .then((data) => {
      if (ttl > 0) {
        if (cached.size >= 128) cached.delete(cached.keys().next().value!);
        cached.set(id, { until: Date.now() + ttl, data });
      }
      return data;
    })
    .finally(() => pending.delete(id));
  pending.set(id, promise);
  return promise;
}

export async function providerJson(
  url: URL,
  init: RequestInit = {},
  timeout = 3000
): Promise<unknown> {
  const signal = AbortSignal.timeout(timeout);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Request-Id', randomUUID());
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { ...init, headers, signal, redirect: 'error' });
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      if (!attempt && res.status >= 500) {
        await delay(180, undefined, { signal });
        continue;
      }
      throw new Error('Provider unavailable');
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_000_000) {
        await reader.cancel();
        throw new Error('Oversized response');
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  throw new Error('Provider unavailable');
}
