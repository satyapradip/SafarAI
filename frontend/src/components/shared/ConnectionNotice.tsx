'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useSocket } from '@/providers/SocketProvider';
import { CONNECTION_NOTICE_COPY, REALTIME_GRACE_MS, connectionNotice } from '@/lib/connection-notice';

/**
 * Shows a small, polite notice only while there is a genuine connection problem (lib/connection-notice.ts).
 * It reports the real state and disappears as soon as the connection is back.
 */
export function ConnectionNotice() {
  const { isConnected } = useSocket();
  const [browserOnline, setBrowserOnline] = useState(true);
  const [wasConnected, setWasConnected] = useState(false);
  const [downSince, setDownSince] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const sync = () => setBrowserOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  // Track how long the realtime connection has been down after it was up; re-check once the grace period ends.
  useEffect(() => {
    if (isConnected) {
      setWasConnected(true);
      setDownSince(null);
      return;
    }
    if (!wasConnected) return;
    const since = Date.now();
    setDownSince(since);
    setNow(since);
    const timer = window.setTimeout(() => setNow(Date.now()), REALTIME_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [isConnected, wasConnected]);

  const kind = connectionNotice({
    browserOnline,
    realtimeConnected: isConnected,
    realtimeWasConnected: wasConnected,
    realtimeDownForMs: downSince === null ? 0 : now - downSince,
  });

  // The live region exists before any message so screen readers announce changes.
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-[45] flex justify-center px-4">
      {kind && (
        <div
          className="pointer-events-auto flex max-w-md items-start gap-3 rounded-card border border-slate-200 bg-surface px-4 py-3 text-sm shadow-overlay animate-fadeIn"
          data-testid="connection-notice"
          data-kind={kind}
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">{CONNECTION_NOTICE_COPY[kind].title}</p>
            <p className="mt-0.5 text-slate-700">{CONNECTION_NOTICE_COPY[kind].body}</p>
          </div>
        </div>
      )}
    </div>
  );
}
