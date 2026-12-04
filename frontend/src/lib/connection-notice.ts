/**
 * Contextual connection feedback (replaces the persistent header "Offline/Connected" badge). A notice is shown
 * only for a genuine failure the traveler can act on:
 * - the browser reports no network (`navigator.onLine === false`);
 * - the realtime connection was established and has now been lost for at least REALTIME_GRACE_MS.
 * A realtime server that was never reached shows nothing: no page depends on it to work (REST is authoritative,
 * CLAUDE.md non-negotiable 5), so a permanent "Offline" label would be noise rather than information.
 */
export const REALTIME_GRACE_MS = 4000;

export type ConnectionNoticeKind = 'browser-offline' | 'realtime-lost';

export interface ConnectionState {
  browserOnline: boolean;
  realtimeConnected: boolean;
  realtimeWasConnected: boolean;
  /** How long the realtime connection has been down after being up (0 while connected). */
  realtimeDownForMs: number;
}

export function connectionNotice(state: ConnectionState): ConnectionNoticeKind | null {
  if (!state.browserOnline) return 'browser-offline';
  if (state.realtimeWasConnected && !state.realtimeConnected && state.realtimeDownForMs >= REALTIME_GRACE_MS) {
    return 'realtime-lost';
  }
  return null;
}

export const CONNECTION_NOTICE_COPY: Record<ConnectionNoticeKind, { title: string; body: string }> = {
  'browser-offline': {
    title: 'You are offline',
    body: 'Trip planning, station search and SOS alerts need a connection. Calling an emergency number from your phone still works.',
  },
  'realtime-lost': {
    title: 'Live updates paused',
    body: 'The connection to SafarAI was lost. Reconnecting… Pages still load their latest saved data.',
  },
};
