import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseJoinAck, realtimeUrl, refreshDelayMs, roomsAfterJoin, tokenExpiresAtMs, TOKEN_REFRESH_LEAD_MS } from './realtime';

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwtWith = (payload: object) => `${b64url({ alg: 'HS256' })}.${b64url(payload)}.signature`;

describe('realtime helpers (DEC-068)', () => {
  it('uses NEXT_PUBLIC_WS_URL, else the API origin (not a hard-coded port)', () => {
    expect(realtimeUrl('https://ws.example.test', 'http://localhost:5055/api/v1')).toBe('https://ws.example.test');
    expect(realtimeUrl(undefined, 'http://localhost:5055/api/v1')).toBe('http://localhost:5055');
    expect(realtimeUrl('  ', 'https://api.example.test/api/v1')).toBe('https://api.example.test');
  });

  it('reads the token expiry without trusting anything else; malformed tokens give null', () => {
    expect(tokenExpiresAtMs(jwtWith({ sub: 'u', exp: 1_800_000_000 }))).toBe(1_800_000_000_000);
    for (const bad of [null, undefined, '', 'abc', 'a.b', jwtWith({ sub: 'u' }), 'a.%%%.c']) {
      expect(tokenExpiresAtMs(bad as string)).toBeNull();
    }
  });

  it('schedules the refresh a minute before expiry, immediately when already due', () => {
    expect(refreshDelayMs(100_000 + TOKEN_REFRESH_LEAD_MS, 0)).toBe(100_000);
    expect(refreshDelayMs(1_000, 5_000)).toBe(0);
    expect(refreshDelayMs(null, 0)).toBeNull();
  });

  it('treats only a well-formed ok acknowledgement as a grant', () => {
    expect(parseJoinAck({ ok: true, room: 'trip:x' })).toEqual({ ok: true, room: 'trip:x' });
    expect(parseJoinAck({ ok: false, code: 'NOT_FOUND' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    for (const bad of [undefined, null, 'ok', { ok: true }, { ok: 'true', room: 'x' }, { ok: false, code: 'WHATEVER' }]) {
      expect(parseJoinAck(bad)).toEqual({ ok: false, code: 'UNAVAILABLE' });
    }
  });

  it('rejoins only rooms granted before; a definitive refusal forgets the room, a transient failure keeps it', () => {
    const granted = new Set(['t1']);
    expect([...roomsAfterJoin(granted, 't2', { ok: true, room: 'trip:t2' })]).toEqual(['t1', 't2']);
    expect([...roomsAfterJoin(granted, 't1', { ok: false, code: 'UNAUTHORIZED' })]).toEqual([]);
    expect([...roomsAfterJoin(granted, 't1', { ok: false, code: 'NOT_FOUND' })]).toEqual([]);
    expect([...roomsAfterJoin(granted, 't1', { ok: false, code: 'UNAVAILABLE' })]).toEqual(['t1']);
    expect([...roomsAfterJoin(granted, 't1', { ok: false, code: 'TIMEOUT' })]).toEqual(['t1']);
    expect([...roomsAfterJoin(new Set(), 't3', { ok: false, code: 'UNAVAILABLE' })]).toEqual([]);
  });
});

describe('SocketProvider authentication (source checks)', () => {
  const provider = readFileSync(resolve(__dirname, '..', 'providers', 'SocketProvider.tsx'), 'utf8');

  it('sends the access token only in the handshake auth payload, read at every (re)connect', () => {
    expect(provider).toMatch(/auth: \(cb\) => \{\s*const current = getAccessToken\(\);\s*cb\(current \? \{ token: current \} : \{\}\);/);
    expect(provider).not.toMatch(/query:\s*\{/);
    expect(provider).not.toMatch(/\?token=|token=\$\{/);
    expect(provider).not.toMatch(/console\.(log|info|debug|warn|error)/);
  });

  it('reconnects on every token change and refreshes through the shared single-flight refresh', () => {
    expect(provider).toContain('subscribeAccessToken(');
    expect(provider).toContain('refresh: refreshSession');
    expect(provider).not.toContain("fetch(`${");
  });
});
