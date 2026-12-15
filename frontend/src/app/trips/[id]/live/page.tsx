'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, LocateFixed, LocateOff, MapPinOff, Navigation, Radio } from 'lucide-react';
import {
  isNewerTripLocation,
  isNewerTripState,
  type LiveTripDto,
  type RoutePlanResponse,
  type TripIntentResponse,
  type TripLocationResult,
  type TripTransitionResult,
  type TripTransitionTarget,
} from '@safarai/types';
import { ApiError, apiClient } from '@/lib/api-client';
import { useAuth } from '@/providers/AuthProvider';
import { useSocket } from '@/providers/SocketProvider';
import { useTripRoom, type TripRoomStatus } from '@/lib/use-trip-room';
import { CONNECTION_STATE_TEXT } from '@/lib/realtime';
import { loginHrefFor } from '@/lib/auth-routes';
import { tripIntentQueryKey } from '@/lib/use-stored-plan-session';
import { isTripPlanId, loadTripConditions, routePlanRequest, editPlanHref } from '@/lib/trip-plan';
import { routeTitle, tripFacts } from '@/lib/trip-results';
import { formatDistanceKm, formatDurationMinutes } from '@/lib/dashboard';
import {
  LIVE_BATTERY_UNKNOWN,
  LIVE_STATUS_TEXT,
  LIVE_TELEMETRY_NOT_CONNECTED,
  LOCATION_PERMISSION_TEXT,
  MAP_UNAVAILABLE_TEXT,
  PAUSE_TO_CANCEL_HINT,
  STRAIGHT_LINE_NOTE,
  TURN_BY_TURN_UNAVAILABLE,
  activeTripIdFrom,
  fixSendDecision,
  formatAge,
  liveTripActions,
  liveTripErrorMessage,
  preferNewerLiveTrip,
  speedFromDevice,
  type LiveTripAction,
  type LocationPermission,
} from '@/lib/live-trip';
import type { DeviceLocationFix } from '@/lib/emergency';
import { Button, ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog } from '@/components/ui/dialog';
import { QuickSOSButton } from '@/components/copilot/QuickSOSButton';

/**
 * Live Trip (Phase 8, DEC-068). Two entry points:
 * - `/trips/<intent id>/live` (from the trip results page): starts a live trip from the plan. Guests are sent to
 *   sign in and brought back here; the plan is kept (intent sessions live 24 h on the server).
 * - `/trips/<trip uuid>/live`: the persisted trip. REST (`GET /trips/:id/live`) is authoritative; socket events
 *   only advance what is held and trigger a reload after every (re)join.
 *
 * Every button calls the backend. Nothing is simulated: no telemetry, no live battery number, no route progress,
 * no ETA, no map tiles (Ola Maps tiles are not integrated, so the map shows an honest unavailable state).
 */

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const liveTripKey = (accountId: string | null, id: string) => ['account', accountId, 'live-trip', id] as const;

export default function LiveTripPage() {
  const params = useParams();
  const id = String(params.id ?? '');
  if (isTripPlanId(id)) return <StartFromPlan planId={id} />;
  if (uuidPattern.test(id)) return <LiveTripView tripId={id} />;
  return (
    <Shell title="Live trip">
      <Notice tone="warning" title="This is not a trip" data-testid="live-trip-unavailable">
        Open a trip plan and choose “Start live trip”.
      </Notice>
    </Shell>
  );
}

function Shell({ title, backHref, children }: { title: string; backHref?: string; children: React.ReactNode }) {
  return (
    <main id="main" className="min-h-screen bg-canvas pb-16 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <Link
            href={backHref ?? '/dashboard'}
            aria-label={backHref ? 'Back to the trip plan' : 'Back to the dashboard'}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-control text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <h1 className="min-w-0 truncate font-display text-xl font-semibold">{title}</h1>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4">{children}</div>
    </main>
  );
}

function Section({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section aria-label={title} className="rounded-card border border-slate-200 bg-surface p-5 shadow-hairline" data-testid={testId}>
      <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-slate-600">{title}</h2>
      <div className="mt-3 space-y-2 text-sm text-slate-700">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- start from a plan

function StartFromPlan({ planId }: { planId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading } = useAuth();
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);

  const intentQuery = useQuery({
    queryKey: tripIntentQueryKey(planId, user?.id ?? null),
    queryFn: () => apiClient<TripIntentResponse>(`/trips/intent/${encodeURIComponent(planId)}`),
    enabled: !authLoading,
    staleTime: 5 * 60 * 1000,
  });
  const intent = intentQuery.data?.intent ?? null;

  const start = useMutation({
    mutationFn: async () => {
      const trip = await apiClient<LiveTripDto>('/trips/live', {
        method: 'POST',
        body: JSON.stringify({ intentSessionId: planId }),
      });
      setCreatedTripId(trip.id);
      if (trip.status !== 'PLANNED') return trip; // already started earlier: open it as it is
      const result = await apiClient<TripTransitionResult>(`/trips/${trip.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ to: 'ACTIVE', expectedVersion: trip.stateVersion }),
      });
      return result.trip;
    },
    onSuccess: (trip) => router.replace(`/trips/${trip.id}/live`),
  });

  const search = searchParams.toString();
  const signInHref = loginHrefFor(pathname ?? `/trips/${planId}/live`, search ? `?${search}` : '');
  const activeTripId = activeTripIdFrom(start.error);

  return (
    <Shell title={intent ? routeTitle(intent) : 'Start live trip'} backHref={editPlanHref(planId)}>
      {intentQuery.isPending || authLoading ? (
        <p role="status" className="text-sm text-slate-600">Loading your trip plan…</p>
      ) : intentQuery.isError ? (
        <Notice tone="critical" title="Trip plan unavailable" data-testid="live-trip-unavailable">
          {intentQuery.error instanceof ApiError && intentQuery.error.statusCode === 404
            ? 'This trip plan has expired or belongs to another account. Plan the trip again to start it.'
            : liveTripErrorMessage(intentQuery.error)}
        </Notice>
      ) : intent ? (
        <>
          <Section title="Your plan">
            <dl className="space-y-2">
              <Row label="From">{intent.origin.name}</Row>
              <Row label="To">{intent.destination.name}</Row>
              <Row label="Start date">{intent.startDate}</Row>
              {intent.evParams && <Row label="Battery at start (you entered)">{intent.evParams.startingSocPercent}%</Row>}
            </dl>
          </Section>

          {!user ? (
            <Notice
              tone="info"
              title="Sign in to start this trip"
              actions={
                <ButtonLink href={signInHref} variant="primary">
                  Sign in to start
                </ButtonLink>
              }
            >
              A live trip is saved to your account. Your plan is kept, and you will come back here after signing in.
            </Notice>
          ) : (
            <Section title="Start">
              <p>
                Starting saves this trip to your account and marks it in progress. You can share your location while
                it runs; SafarAI keeps only your latest position and deletes it when the trip ends.
              </p>
              <Button variant="primary" onClick={() => start.mutate()} isLoading={start.isPending} data-testid="start-live-trip">
                <Navigation className="h-4 w-4" aria-hidden="true" />
                Start trip
              </Button>
              {start.isError && (
                <Notice
                  tone="critical"
                  actions={
                    <>
                      {activeTripId && <ButtonLink href={`/trips/${activeTripId}/live`}>Open the trip in progress</ButtonLink>}
                      {createdTripId && createdTripId !== activeTripId && (
                        <ButtonLink href={`/trips/${createdTripId}/live`} variant="secondary">
                          Open this trip
                        </ButtonLink>
                      )}
                    </>
                  }
                >
                  {liveTripErrorMessage(start.error)}
                </Notice>
              )}
            </Section>
          )}
        </>
      ) : null}
    </Shell>
  );
}

// ---------------------------------------------------------------- persisted live trip

interface DeviceFixState {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  speedKmh: number | null;
  /** When the device measured this position (ms since epoch); null when not reported. */
  timestamp: number | null;
}

function LiveTripView({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const accountId = user?.id ?? null;
  const { connectionState } = useSocket();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [notice, setNotice] = useState<{ tone: 'critical' | 'warning' | 'positive'; text: string; activeTripId?: string | null } | null>(null);
  const [confirming, setConfirming] = useState<LiveTripAction | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const tripQuery = useQuery({
    queryKey: liveTripKey(accountId, tripId),
    queryFn: async () =>
      preferNewerLiveTrip(queryClient.getQueryData<LiveTripDto>(liveTripKey(accountId, tripId)), await apiClient<LiveTripDto>(`/trips/${tripId}/live`)),
    enabled: Boolean(user) && !authLoading,
  });
  const { data: trip, isError: tripUnavailable } = tripQuery;
  const reload = useCallback(() => void queryClient.invalidateQueries({ queryKey: liveTripKey(accountId, tripId) }), [queryClient, accountId, tripId]);

  const isLive = trip?.status === 'ACTIVE' || trip?.status === 'PAUSED' || trip?.status === 'PLANNED';
  const roomStatus = useTripRoom(tripId, Boolean(user) && Boolean(trip) && isLive, {
    onState: (event) => {
      const held = queryClient.getQueryData<LiveTripDto>(liveTripKey(accountId, tripId)) ?? null;
      if (isNewerTripState(held, event)) reload(); // REST stays authoritative for the full state
    },
    onLocation: (event) => {
      queryClient.setQueryData<LiveTripDto>(liveTripKey(accountId, tripId), (held) => {
        if (!held || held.status !== 'ACTIVE' || !isNewerTripLocation(held.lastLocation, event)) return held;
        const { tripId: _ignored, ...lastLocation } = event;
        void _ignored;
        return { ...held, lastLocation };
      });
    },
    onJoined: reload,
  });

  const transition = useMutation({
    mutationFn: (to: TripTransitionTarget) =>
      apiClient<TripTransitionResult>(`/trips/${tripId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ to, expectedVersion: trip?.stateVersion }),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(liveTripKey(accountId, tripId), result.trip);
      void queryClient.invalidateQueries({ queryKey: ['account', accountId, 'trip-history'] });
      void queryClient.invalidateQueries({ queryKey: ['account', accountId, 'trip-detail', tripId] });
      setNotice(
        result.trip.status === 'COMPLETED'
          ? { tone: 'positive', text: 'Trip ended. Your stored location was deleted.' }
          : result.trip.status === 'CANCELLED'
            ? { tone: 'positive', text: 'Trip cancelled. Your stored location was deleted.' }
            : null
      );
    },
    onError: (error) => {
      setNotice({ tone: 'critical', text: liveTripErrorMessage(error), activeTripId: activeTripIdFrom(error) });
      if (error instanceof ApiError && (error.statusCode === 409 || error.statusCode === 404)) reload();
    },
  });

  // ---------------- device location: opt-in, ACTIVE only, latest fix only ----------------
  const [sharing, setSharing] = useState(false);
  const [permission, setPermission] = useState<LocationPermission>('unknown');
  const [deviceFix, setDeviceFix] = useState<DeviceFixState | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const lastSent = useRef<{ sentAtMs: number; fixTimestamp: number } | null>(null);
  const sendingRef = useRef(false);
  const tripStatus = trip?.status;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermission('unsupported');
      return;
    }
    let status: PermissionStatus | null = null;
    const update = () => status && setPermission(status.state as LocationPermission);
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((s) => {
        status = s;
        update();
        s.addEventListener('change', update);
      })
      .catch(() => setPermission('unknown'));
    return () => status?.removeEventListener('change', update);
  }, []);

  const postFix = useCallback(
    async (fix: DeviceFixState) => {
      const decision = fixSendDecision(fix, lastSent.current, Date.now());
      if (!decision.send) {
        if (decision.reason === 'IMPRECISE') setLocationMessage('Your position is not precise enough to share yet.');
        return;
      }
      if (sendingRef.current || fix.timestamp === null || fix.accuracyM === null) return;
      sendingRef.current = true;
      lastSent.current = { sentAtMs: Date.now(), fixTimestamp: fix.timestamp };
      try {
        const result = await apiClient<TripLocationResult>(`/trips/${tripId}/location`, {
          method: 'POST',
          body: JSON.stringify({
            latitude: fix.latitude,
            longitude: fix.longitude,
            accuracyM: fix.accuracyM,
            recordedAt: new Date(fix.timestamp).toISOString(),
          }),
        });
        setLocationMessage(null);
        queryClient.setQueryData<LiveTripDto>(liveTripKey(accountId, tripId), (held) =>
          held && result.lastLocation && isNewerTripLocation(held.lastLocation, result.lastLocation)
            ? { ...held, lastLocation: result.lastLocation }
            : held
        );
      } catch (error) {
        setLocationMessage(liveTripErrorMessage(error));
        if (error instanceof ApiError && error.code === 'TRIP_NOT_ACTIVE') reload();
      } finally {
        sendingRef.current = false;
      }
    },
    [accountId, tripId, queryClient, reload]
  );

  useEffect(() => {
    if (!sharing || tripStatus !== 'ACTIVE') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMessage('This browser cannot share your location.');
      return;
    }
    setLocationMessage(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const fix: DeviceFixState = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyM: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
          // Speed only when the device reports it; it is never derived, modelled or assumed.
          speedKmh: speedFromDevice(pos.coords.speed),
          timestamp: Number.isFinite(pos.timestamp) ? pos.timestamp : null,
        };
        setDeviceFix(fix);
        void postFix(fix);
      },
      (err) => {
        if (err.code === 1) {
          setPermission('denied');
          setSharing(false);
          setLocationMessage(LOCATION_PERMISSION_TEXT.denied);
        } else {
          setLocationMessage('Your device could not determine its position. Still trying…');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    // Cleared when sharing stops, the trip leaves ACTIVE (paused, ended, cancelled) or the page closes.
    return () => navigator.geolocation.clearWatch(watchId);
  }, [sharing, tripStatus, postFix]);

  useEffect(() => {
    if (tripStatus && tripStatus !== 'ACTIVE') setSharing(false);
  }, [tripStatus]);

  const sosLocationFix: DeviceLocationFix | null = deviceFix
    ? { latitude: deviceFix.latitude, longitude: deviceFix.longitude, accuracyMeters: deviceFix.accuracyM, timestamp: deviceFix.timestamp }
    : null;

  // ---------------- planned figures (estimates from the plan, while the plan session exists) ----------------
  const planned = usePlannedFacts(trip?.sourceIntentId ?? null, user?.id ?? null);

  // ---------------- render ----------------
  if (authLoading) {
    return (
      <Shell title="Live trip">
        <p role="status" className="text-sm text-slate-600">Loading…</p>
      </Shell>
    );
  }
  if (!user) {
    return (
      <Shell title="Live trip">
        <Notice
          tone="info"
          title="Sign in to see this trip"
          actions={<ButtonLink href={loginHrefFor(pathname ?? `/trips/${tripId}/live`)} variant="primary">Sign in</ButtonLink>}
        >
          Live trips belong to an account.
        </Notice>
      </Shell>
    );
  }
  if (tripUnavailable) {
    return (
      <Shell title="Live trip">
        <Notice
          tone="critical"
          title="Trip unavailable"
          data-testid="live-trip-unavailable"
          actions={<Button onClick={() => void tripQuery.refetch()}>Try again</Button>}
        >
          {liveTripErrorMessage(tripQuery.error)}
        </Notice>
      </Shell>
    );
  }
  if (!trip) {
    return (
      <Shell title="Live trip">
        <p role="status" className="text-sm text-slate-600">Loading your trip…</p>
      </Shell>
    );
  }

  const actions = liveTripActions(trip);
  const ended = trip.status === 'COMPLETED' || trip.status === 'CANCELLED';
  const backHref = trip.sourceIntentId ? `/trips/${trip.sourceIntentId}` : undefined;

  return (
    <Shell title={`${trip.startLocationName} → ${trip.endLocationName}`} backHref={backHref}>
      <div className="flex flex-wrap items-center gap-2" data-testid="live-trip-status">
        <Badge tone={trip.status === 'ACTIVE' ? 'positive' : ended ? 'neutral' : 'info'}>{LIVE_STATUS_TEXT[trip.status]}</Badge>
        {!ended && <ConnectionBadge connectionState={connectionState} roomStatus={roomStatus} />}
        {trip.startedAt && <span className="text-xs text-slate-600">Started {formatAge(trip.startedAt, nowMs)}</span>}
      </div>

      {notice && (
        <Notice
          tone={notice.tone}
          actions={notice.activeTripId ? <ButtonLink href={`/trips/${notice.activeTripId}/live`}>Open the trip in progress</ButtonLink> : undefined}
        >
          {notice.text}
        </Notice>
      )}

      {!ended && (
        <Section title="Trip controls" testId="live-trip-controls">
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <Button
                key={action.to}
                variant={action.variant}
                size="lg"
                className="min-h-14 min-w-[8rem]"
                isLoading={transition.isPending && transition.variables === action.to}
                disabled={transition.isPending}
                onClick={() => (action.confirm ? setConfirming(action) : transition.mutate(action.to))}
              >
                {action.label}
              </Button>
            ))}
          </div>
          {trip.status === 'ACTIVE' && <p className="text-xs text-slate-600">{PAUSE_TO_CANCEL_HINT}</p>}
        </Section>
      )}

      {ended && (
        <Section title="Trip finished">
          <p>
            {trip.status === 'COMPLETED' ? 'This trip is finished.' : 'This trip was cancelled.'}
            {trip.endedAt && ` (${formatAge(trip.endedAt, nowMs)})`} No location is stored for it.
          </p>
          <div className="flex flex-wrap gap-2">
            {trip.status === 'COMPLETED' && (
              <ButtonLink href={`/trips/${encodeURIComponent(trip.id)}/summary`}>View trip details</ButtonLink>
            )}
            <ButtonLink href="/dashboard" variant={trip.status === 'COMPLETED' ? 'secondary' : 'primary'}>Go to dashboard</ButtonLink>
            <ButtonLink href="/trips/plan" variant="secondary">Plan another trip</ButtonLink>
          </div>
        </Section>
      )}

      {!ended && (
        <Section title="Your location" testId="live-trip-location">
          <p className="text-xs text-slate-600">{LOCATION_PERMISSION_TEXT[permission]}</p>
          {trip.status === 'ACTIVE' ? (
            <Button
              variant={sharing ? 'secondary' : 'primary'}
              onClick={() => setSharing((s) => !s)}
              disabled={permission === 'unsupported'}
              aria-pressed={sharing}
            >
              {sharing ? <LocateOff className="h-4 w-4" aria-hidden="true" /> : <LocateFixed className="h-4 w-4" aria-hidden="true" />}
              {sharing ? 'Stop sharing location' : 'Share my location'}
            </Button>
          ) : (
            <p>Location is shared only while the trip is in progress.</p>
          )}
          {locationMessage && <p role="status" className="text-amber-800">{locationMessage}</p>}
          <dl className="space-y-2">
            <Row label="Last known location">
              {trip.lastLocation ? (
                <>
                  {trip.lastLocation.latitude.toFixed(5)}, {trip.lastLocation.longitude.toFixed(5)}{' '}
                  <span className="font-normal text-slate-600">
                    (±{trip.lastLocation.accuracyM} m, {formatAge(trip.lastLocation.recordedAt, nowMs)})
                  </span>
                </>
              ) : (
                <StatusBadge kind="unknown" label="No location shared yet" />
              )}
            </Row>
            {deviceFix?.speedKmh !== null && deviceFix?.speedKmh !== undefined && (
              <Row label="Speed (reported by your device)">{deviceFix.speedKmh} km/h</Row>
            )}
            <Row label="To destination">
              {trip.straightLineKmToDestination !== null ? `${trip.straightLineKmToDestination} km in a straight line` : '—'}
            </Row>
          </dl>
          <p className="text-xs text-slate-600">{STRAIGHT_LINE_NOTE} Route progress and arrival time are not calculated.</p>
        </Section>
      )}

      <Section title="Battery and plan" testId="live-trip-battery">
        <dl className="space-y-2">
          <Row label="Battery at start (you entered)">{trip.startSocPercent !== null ? `${trip.startSocPercent}%` : '—'}</Row>
          <Row label="Live battery">
            <StatusBadge kind="not-connected" label="Not available" />
          </Row>
          {planned.facts ? (
            <>
              <Row label="Planned distance (estimate)">{formatDistanceKm(planned.facts.distanceKm)}</Row>
              <Row label="Planned driving time (estimate)">{formatDurationMinutes(planned.facts.durationMinutes)}</Row>
              {planned.facts.arrival && (
                <Row label="Planned arrival battery (estimate)">
                  {planned.facts.arrival.kind === 'RUNS_OUT' ? 'Not enough charge without a stop' : `${Math.round(planned.facts.arrival.percent)}%`}
                </Row>
              )}
            </>
          ) : (
            <Row label="Planned figures">
              <span className="font-normal text-slate-600">{planned.message}</span>
            </Row>
          )}
        </dl>
        <p className="text-xs text-slate-600">
          {LIVE_BATTERY_UNKNOWN} {LIVE_TELEMETRY_NOT_CONNECTED} Planned figures are estimates from your trip plan, not measurements.
          Charging stops in the plan are suggestions; nothing is reserved.
        </p>
        {backHref && (
          <Link href={backHref} className="text-sm font-medium text-azure-700 underline-offset-2 hover:underline">
            Open the trip plan
          </Link>
        )}
      </Section>

      <Section title="Map" testId="live-trip-map">
        <div className="flex items-start gap-3" role="status" data-testid="map-unavailable">
          <MapPinOff className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          <div>
            <p>{MAP_UNAVAILABLE_TEXT}</p>
            <p className="mt-1 text-xs text-slate-600">{TURN_BY_TURN_UNAVAILABLE}</p>
          </div>
        </div>
      </Section>

      <QuickSOSButton currentLocation={sosLocationFix} />

      <Dialog open={confirming !== null} onClose={() => setConfirming(null)} aria-labelledby="live-confirm-title">
        {confirming?.confirm && (
          <div className="space-y-4 p-5">
            <h2 id="live-confirm-title" className="font-display text-lg font-semibold text-slate-900">
              {confirming.confirm.title}
            </h2>
            <p className="text-sm text-slate-700">{confirming.confirm.body}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(null)}>
                Keep the trip
              </Button>
              <Button
                variant={confirming.variant === 'danger' ? 'danger' : 'primary'}
                onClick={() => {
                  const to = confirming.to;
                  setConfirming(null);
                  transition.mutate(to);
                }}
              >
                {confirming.confirm.confirmLabel}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </Shell>
  );
}

function ConnectionBadge({ connectionState, roomStatus }: { connectionState: keyof typeof CONNECTION_STATE_TEXT; roomStatus: TripRoomStatus }) {
  const text =
    connectionState !== 'connected'
      ? CONNECTION_STATE_TEXT[connectionState]
      : roomStatus === 'joined'
        ? 'Live updates on'
        : roomStatus === 'refused'
          ? 'Live updates refused: sign in again'
          : roomStatus === 'joining'
            ? 'Joining live updates…'
            : 'Live updates unavailable';
  const tone = connectionState === 'connected' && roomStatus === 'joined' ? 'positive' : roomStatus === 'refused' ? 'critical' : 'warning';
  return (
    <Badge tone={tone} icon={<Radio className="h-3.5 w-3.5" aria-hidden="true" />}>
      <span role="status" aria-live="polite">{text}</span>
    </Badge>
  );
}

/**
 * Planned distance, driving time and arrival battery from the backend planner, for the plan this trip was started
 * from, while that plan session exists (24 h) and its driving conditions are on this device. Same query keys as
 * the results page, so an open plan is not requested twice. Otherwise the figures are unavailable, never guessed.
 */
function usePlannedFacts(intentId: string | null, userId: string | null) {
  const intentQuery = useQuery({
    queryKey: tripIntentQueryKey(intentId, userId),
    queryFn: () => apiClient<TripIntentResponse>(`/trips/intent/${encodeURIComponent(intentId ?? '')}`),
    enabled: intentId !== null,
    staleTime: 5 * 60 * 1000,
  });
  const intent = intentQuery.data?.intent ?? null;
  const conditions = useMemo(() => {
    if (!intentId) return null;
    try {
      return loadTripConditions(localStorage, intentId);
    } catch {
      return null;
    }
  }, [intentId]);
  const planRequest = intent && conditions ? routePlanRequest(intent, conditions) : null;
  const planQuery = useQuery({
    queryKey: ['route-plan', intentId, planRequest],
    queryFn: () => apiClient<RoutePlanResponse>('/routes/plan', { method: 'POST', body: JSON.stringify(planRequest) }),
    enabled: planRequest !== null,
    staleTime: 10 * 60 * 1000,
  });
  const facts = tripFacts(planQuery.data ?? null, null);
  let message = 'Unavailable';
  if (!intentId) message = 'Unavailable: this trip has no plan';
  else if (intentQuery.isPending || planQuery.isFetching) message = 'Loading…';
  else if (intentQuery.isError) message = 'Unavailable: the plan has expired';
  else if (!planRequest) message = 'Unavailable: open the trip plan on this device';
  else if (planQuery.isError) message = 'Unavailable: the plan could not be recalculated';
  return { facts, message };
}
