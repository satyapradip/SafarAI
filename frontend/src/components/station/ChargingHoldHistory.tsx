'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ChargingSessionDto } from '@safarai/types';
import { CalendarClock, Loader2 } from 'lucide-react';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { PageHeader } from '@/components/ui/page-header';
import { getSessionEpoch } from '@/lib/api-client';
import { useChargingHoldOperations, type HoldCancellationPhase } from '@/lib/charging-hold-operations';
import {
  canCancelHold,
  chargingHoldStatusLabel,
  formatHoldDateTime,
  holdHistoryOfflineError,
} from '@/lib/charging-holds';
import { describeSlotHold } from '@/lib/slot-hold';
import { useAuth } from '@/providers/AuthProvider';

export function ChargingHoldHistory() {
  const { user } = useAuth();
  const sessionEpoch = getSessionEpoch();
  return user ? <AccountHoldHistory key={sessionEpoch} userId={user.id} sessionEpoch={sessionEpoch} /> : null;
}

function subscribeToConnectivity(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

function AccountHoldHistory({ userId, sessionEpoch }: { userId: string; sessionEpoch: number }) {
  const { historyKey, operations, clearFeedback, loadHistory, cancelHold } = useChargingHoldOperations(userId, sessionEpoch);
  const online = useSyncExternalStore(subscribeToConnectivity, () => navigator.onLine, () => true);
  const history = useQuery({
    queryKey: historyKey,
    queryFn: ({ signal }) => loadHistory(signal),
    staleTime: 0,
    enabled: online,
    networkMode: 'always',
    refetchOnReconnect: true,
  });
  const [now, setNow] = useState(Date.now);
  const [selected, setSelected] = useState<ChargingSessionDto | null>(null);
  const [offlineMessage, setOfflineMessage] = useState(false);
  const feedback = offlineMessage
    ? { success: false, title: 'Cancellation was not sent', text: 'You are offline. Nothing was sent. Reconnect, then choose and confirm the hold again.' }
    : operations.feedback;
  const phases = Array.from(operations.holds.values(), (operation) => operation.phase);
  const sending = phases.includes('sending');
  const reconciling = phases.some((phase) => phase !== 'sending');
  const pending = !!selected && operations.holds.has(selected.id);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const keepHoldRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let deadline: ReturnType<typeof setTimeout>;
    const updateClock = () => {
      const current = Date.now();
      setNow(current);
      const nextStart = history.data?.reduce((next, hold) => (
        canCancelHold(hold, current) ? Math.min(next, Date.parse(hold.slotStartTime)) : next
      ), Infinity) ?? Infinity;
      if (Number.isFinite(nextStart)) deadline = setTimeout(updateClock, Math.min(nextStart - current, 2_147_483_647));
    };
    updateClock();
    return () => clearTimeout(deadline);
  }, [history.data]);

  useEffect(() => {
    if (selected && operations.feedback?.holdId === selected.id) setSelected(null);
  }, [operations.feedback, selected]);

  useEffect(() => {
    if ((offlineMessage || operations.feedback) && !selected) feedbackRef.current?.focus();
  }, [offlineMessage, operations.feedback, selected]);

  function confirmCancellation() {
    if (!selected || pending) return;
    if (!navigator.onLine) {
      setOfflineMessage(true);
      setSelected(null);
      return;
    }

    const current = history.data?.find((hold) => hold.id === selected.id);
    if (history.isError || !current || !canCancelHold(current, Date.now())) {
      setNow(Date.now());
      return;
    }
    void cancelHold(current.id);
  }

  const selectedIsCancellable = history.data?.some((hold) => hold.id === selected?.id && canCancelHold(hold, now));
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Charging"
        title="My charging holds"
        description="Review your charging records. A hold can only be cancelled before its slot starts."
        actions={<ButtonLink href="/stations" variant="secondary">Browse stations</ButtonLink>}
      />
      {feedback && (
        <div ref={feedbackRef} tabIndex={-1}>
          <Notice
            tone={feedback.success ? 'positive' : 'critical'}
            title={feedback.title}
          >
            {feedback.text}
          </Notice>
        </div>
      )}
      {sending && !pending && <Notice tone="info">Waiting for the cancellation result. You can leave this page.</Notice>}
      {reconciling && online && !history.isError && (
        <Notice
          tone="info"
          actions={<Button variant="secondary" isLoading={history.isFetching} onClick={() => void history.refetch()}>Refresh history</Button>}
        >
          Checking the latest status of your cancellation.
        </Notice>
      )}
      {!online ? (
        <AccountLoadError subject="Your charging holds" error={holdHistoryOfflineError()} onRetry={() => void history.refetch()} />
      ) : history.isPending ? (
        <p role="status" className="flex items-center gap-2 rounded-card border border-slate-200 bg-surface p-6 text-sm text-slate-700">
          <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
          Loading your charging holds…
        </p>
      ) : history.isError ? (
        <AccountLoadError subject="Your charging holds" error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="No charging holds yet"
          description="Your charging records will appear here when you have some."
        />
      ) : (
        <ul aria-label="Charging hold history" className="grid gap-4 lg:grid-cols-2">
          {history.data.map((hold) => (
            <ChargingHoldCard
              key={hold.id}
              hold={hold}
              now={now}
              cancellationPhase={operations.holds.get(hold.id)?.phase}
              onCancel={() => {
                setOfflineMessage(false);
                clearFeedback();
                setSelected(hold);
              }}
            />
          ))}
        </ul>
      )}
      <Dialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        aria-labelledby="cancel-hold-title"
        aria-describedby="cancel-hold-description"
        initialFocusRef={keepHoldRef}
        className="space-y-4 p-5 sm:p-6"
      >
        <h2 id="cancel-hold-title" className="font-display text-xl font-semibold text-slate-900">Cancel this hold?</h2>
        <p id="cancel-hold-description" className="text-sm text-slate-700">
          This changes your SafarAI record for {selected?.stationName?.trim() || 'this station'}.
          No charging operator will be contacted.
        </p>
        {!online && !pending && <Notice tone="warning">You are offline. A cancellation cannot be sent.</Notice>}
        {!selectedIsCancellable && !pending && (
          <p role="status" className="text-sm text-slate-700">This record is no longer available for cancellation.</p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button id="keep-charging-hold" ref={keepHoldRef} variant="secondary" onClick={() => setSelected(null)}>
            {pending ? 'Close' : 'Keep hold'}
          </Button>
          <Button
            id="confirm-cancel-charging-hold"
            variant="danger"
            isLoading={pending}
            disabled={online && (!selectedIsCancellable || history.isError)}
            onClick={() => void confirmCancellation()}
          >
            {pending ? 'Cancelling…' : 'Cancel hold'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function ChargingHoldCard({ hold, now, cancellationPhase, onCancel }: {
  hold: ChargingSessionDto;
  now: number;
  cancellationPhase?: HoldCancellationPhase;
  onCancel: () => void;
}) {
  const stationName = hold.stationName?.trim() || 'Station name unavailable';
  return (
    <li className="min-w-0 space-y-4 rounded-card border border-slate-200 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="break-words font-display text-lg font-semibold text-slate-900">{stationName}</h2>
        <span className="rounded-control bg-surface-subtle px-2.5 py-1 text-sm font-semibold text-slate-700">
          {chargingHoldStatusLabel(hold.status)}
        </span>
      </div>
      <dl className="grid gap-x-4 gap-y-3 text-sm text-slate-700 sm:grid-cols-2">
        <div><dt className="font-semibold text-slate-900">Slot starts</dt><dd><HoldTime value={hold.slotStartTime} /></dd></div>
        <div><dt className="font-semibold text-slate-900">Slot ends</dt><dd><HoldTime value={hold.slotEndTime} /></dd></div>
        <div><dt className="font-semibold text-slate-900">Recorded</dt><dd><HoldTime value={hold.createdAt} /></dd></div>
        <div><dt className="font-semibold text-slate-900">Vehicle</dt><dd>{hold.vehicleModel?.trim() || 'Unavailable'}</dd></div>
        <div className="sm:col-span-2">
          <dt className="font-semibold text-slate-900">Reference</dt>
          <dd className="break-all font-mono text-xs">{hold.id || 'Unavailable'}</dd>
        </div>
      </dl>
      <p className="text-sm text-slate-700">{describeSlotHold(hold).body}</p>
      <div className="flex flex-wrap items-center gap-3">
        {hold.stationId && (
          <ButtonLink href={`/stations/${encodeURIComponent(hold.stationId)}`} variant="secondary">
            View station
          </ButtonLink>
        )}
        {canCancelHold(hold, now) ? (
          <Button id={`cancel-hold-${hold.id}`} variant="secondary" disabled={cancellationPhase !== undefined} onClick={onCancel} aria-label={`Cancel hold at ${stationName}`}>
            {cancellationPhase === 'sending' ? 'Cancellation pending' : cancellationPhase ? 'Checking cancellation status' : 'Cancel hold'}
          </Button>
        ) : (
          <span className="text-sm text-slate-600">Cancellation unavailable</span>
        )}
      </div>
    </li>
  );
}

function HoldTime({ value }: { value: string }) {
  const label = formatHoldDateTime(value);
  return label ? <time dateTime={value}>{label}</time> : <>Unavailable</>;
}
