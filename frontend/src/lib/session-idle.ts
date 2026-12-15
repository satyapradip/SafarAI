import { getAccessToken, recordSessionInput, refreshSession, subscribeAccessToken } from './api-client';
import { tokenIdleUntilMs } from './realtime';

const SYNC_INTERVAL = 5 * 60_000;
const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/** Only real, visible interaction extends a session. A sleeping tab checks its deadline before accepting input. */
export function monitorSessionIdle(onExpired: () => void): () => void {
  let deadline = tokenIdleUntilMs(getAccessToken());
  if (deadline === null) return () => undefined;

  let expiryTimer: number;
  let syncTimer: number | undefined;
  let ended = false;
  let lastSync = 0;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('safarai:session-idle') : null;

  const check = () => {
    if (ended || deadline === null) return;
    window.clearTimeout(expiryTimer);
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      ended = true;
      window.clearTimeout(syncTimer);
      onExpired();
      return;
    }
    expiryTimer = window.setTimeout(check, remaining);
  };

  const update = (value: unknown) => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || ended || deadline === null || value <= deadline) return;
    deadline = value;
    check();
  };
  if (channel) channel.onmessage = event => update(event.data);
  const unsubscribe = subscribeAccessToken(token => {
    const next = tokenIdleUntilMs(token);
    if (next !== null && deadline !== null && next > deadline && !ended) {
      update(next);
      channel?.postMessage(next);
    }
  });

  // Batch activity, using the same single-flight refresh and cross-tab lock as API retries.
  // No interval runs on an idle tab. The server subtracts any delay from the reported activity.
  const sync = () => {
    syncTimer = undefined;
    if (ended || !getAccessToken()) return;
    lastSync = Date.now();
    void refreshSession().catch(check);
  };
  const input = (event: Event) => {
    if (!event.isTrusted || document.hidden || ended || deadline === null) return;
    if (Date.now() >= deadline) return check();
    recordSessionInput();
    if (syncTimer === undefined) {
      const delay = Math.max(0, lastSync + SYNC_INTERVAL - Date.now());
      syncTimer = window.setTimeout(sync, delay);
    }
  };

  check();
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  for (const type of INPUT_EVENTS) window.addEventListener(type, input, { capture: true, passive: true });
  return () => {
    ended = true;
    window.clearTimeout(expiryTimer);
    window.clearTimeout(syncTimer);
    unsubscribe();
    channel?.close();
    window.removeEventListener('pageshow', check);
    document.removeEventListener('visibilitychange', check);
    for (const type of INPUT_EVENTS) window.removeEventListener(type, input, true);
  };
}
