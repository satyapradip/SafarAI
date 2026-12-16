'use client';
import type {DiscoveryItem} from '@safarai/types';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Compass, Loader2, Navigation, OctagonAlert, PencilLine, RotateCcw, Share2 } from 'lucide-react';
import { deriveChargingUiState, resolvedPolicyDisplay, type LiveTripDto, type RoutePlanResponse, type TripIntentResponse } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { ApiError, apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { tripIntentQueryKey } from '@/lib/use-stored-plan-session';
import {
  conditionsFromParams,
  editPlanHref,
  isTripPlanId,
  loadTripConditions,
  routeCalculateRequest,
  routeFailureMessage,
  routePlanRequest,
  saveTripConditions,
  tripResultsHref,
  type TripConditions,
} from '@/lib/trip-plan';
import { MAP_TILE_SOURCE, estimatedChargingNeeded, routeProvenanceText, routeTitle, tripFacts, vehicleInputRows, type RouteCalculateResponse } from '@/lib/trip-results';
import { deriveTripViability } from '@/lib/trip-viability';
import { TRIP_SESSION_SIGN_IN_REQUIRED, TRIP_SESSION_UNAVAILABLE, EV_ITINERARY_FACTS_REQUIRED } from '@/lib/trip-session';
import { plannerLiveHref } from '@/lib/trip-navigation';
import { wizardPrefillHref } from '@/lib/place-selection';
import { formatDistanceKm, formatDurationMinutes } from '@/lib/dashboard';
import { shareOrCopyLink, shareOutcomeMessage } from '@/lib/share-link';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { StatusBadge } from '@/components/ui/status-badge';
import { DiscoveryPanel } from '@/components/station/DiscoveryPanel';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';
import { ChargingPlanCard } from '@/components/route/ChargingPlanCard';
import { ConditionsForm } from '@/components/trip/ConditionsForm';
import { ItinerarySection } from '@/components/trip/ItinerarySection';

/**
 * Trip results (DOCS/PAGES.md §5.8, DESIGN.md §13, DEC-065). The plan is the trip-intent session `[id]`
 * (GET /trips/intent/:id). An EV trip with its driving conditions is planned by the energy engine
 * (POST /routes/plan: route, energy, charging); any trip shows the provider route with its provenance
 * (POST /routes/calculate, a cache hit after the plan). Day-by-day suggestions are requested on demand.
 * Every state has one h1, and a 4xx is never re-requested (lib/query-retry.ts).
 */
function TripResultsContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const tripId = String(params.id ?? '');
  const validId = isTripPlanId(tripId);
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [discovery,setDiscovery]=useState<DiscoveryItem[]>([]);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => apiClient<LiveTripDto>('/trips/live', { method: 'POST', body: JSON.stringify({ intentSessionId: tripId }) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['account', userId, 'trip-history'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', userId, 'trips'] });
    },
  });

  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [isViabilityDialogOpen, setIsViabilityDialogOpen] = useState(false);
  const dialogBackRef = useRef<HTMLButtonElement | null>(null);

  // The plan itself (shared key with the dashboard and header: one request).
  const intentQuery = useQuery({
    queryKey: tripIntentQueryKey(validId ? tripId : null, userId),
    queryFn: () => apiClient<TripIntentResponse>(`/trips/intent/${encodeURIComponent(tripId)}`),
    enabled: validId && !authLoading,
    staleTime: 5 * 60 * 1000,
  });
  const intent = intentQuery.data?.intent ?? null;
  const isEv = intent?.mode === 'EV';

  // Driving conditions: from the link, else kept on this device for this plan.
  const urlConditions = useMemo(() => conditionsFromParams(searchParams), [searchParams]);
  const [storedConditions, setStoredConditions] = useState<TripConditions | null>(null);
  useEffect(() => {
    if (urlConditions || !validId) return;
    try {
      setStoredConditions(loadTripConditions(localStorage, tripId));
    } catch {
      setStoredConditions(null);
    }
  }, [urlConditions, validId, tripId]);
  const conditions = urlConditions ?? storedConditions;

  const planRequest = intent && conditions ? routePlanRequest(intent, conditions) : null;
  // Let travelers see the route while separate terrain and charging checks run.
  const routeQuery = useQuery({
    queryKey: ['route-calculate', tripId],
    queryFn: ({signal}) => intent
      ? apiClient<RouteCalculateResponse>('/routes/calculate',{method:'POST',body:JSON.stringify(routeCalculateRequest(intent)),signal:AbortSignal.any([signal,AbortSignal.timeout(35000)])})
      : Promise.reject(new Error('No trip plan')),
    enabled:intent!==null,
    staleTime:10*60*1000,
  });
  const planQuery = useQuery({
    queryKey:['route-plan',tripId,planRequest],
    queryFn:({signal})=>apiClient<RoutePlanResponse>('/routes/plan',{method:'POST',body:JSON.stringify(planRequest),signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])}),
    enabled:planRequest!==null && routeQuery.isSuccess,
    staleTime:10*60*1000,
  });
  const route=routeQuery.data?.route.data ?? null;
  const plan=planQuery.data ?? null;
  const facts=tripFacts(plan,routeQuery.data?.totals ?? null);
  const needsChargeEstimate = estimatedChargingNeeded(plan);

  // Remember this plan on the device (dashboard "Continue your journey"), with the provider distance.
  useEffect(() => {
    if (!intent || !facts) return;
    try {
      localStorage.setItem(
        'safarai_last_active_trip',
        JSON.stringify({
          originName: intent.origin.name,
          destinationName: intent.destination.name,
          originCoords: [intent.origin.latitude, intent.origin.longitude],
          destCoords: [intent.destination.latitude, intent.destination.longitude],
          tripId,
          totalDistanceKm: facts.distanceKm,
          mode: intent.mode,
        })
      );
      window.dispatchEvent(new Event('safarai_active_trip_updated'));
    } catch {
      // Storage unavailable: the results are unaffected.
    }
  }, [intent, facts?.distanceKm, tripId]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyConditions = (c: TripConditions) => {
    try {
      saveTripConditions(localStorage, tripId, c);
    } catch {
      // Storage unavailable: the link still carries them.
    }
    router.replace(tripResultsHref(tripId, c));
  };

  const handleShare = async () => {
    setIsSharing(true);
    setShareMessage(null);
    const outcome = await shareOrCopyLink({ title: intent ? routeTitle(intent) : 'SafarAI trip', url: window.location.href }, navigator);
    setShareMessage(shareOutcomeMessage(outcome));
    setIsSharing(false);
  };

  // ---------- Unavailable states (each with its own h1) ----------
  if (!validId) {
    return (
      <StateScreen title="Trip plan not found" body="This link does not point to a SafarAI trip plan. Nothing has been planned.">
        <ButtonLink href="/trips/plan" variant="primary">
          <Compass className="h-4 w-4" aria-hidden="true" />
          Plan a trip
        </ButtonLink>
      </StateScreen>
    );
  }
  if (intentQuery.isPending) {
    return (
      <StateScreen title="Loading your trip plan" busy>
        <Loader2 className="h-6 w-6 text-azure-600 motion-safe:animate-spin" aria-hidden="true" />
      </StateScreen>
    );
  }
  if (intentQuery.isError) {
    const status = intentQuery.error instanceof ApiError ? intentQuery.error.statusCode : null;
    if (status === 404 || status === 401) {
      const replan = replanFromLink(searchParams);
      return (
        <StateScreen
          title={status === 401 ? 'Sign in to open this trip plan' : 'This trip plan is no longer available'}
          body={status === 401 ? TRIP_SESSION_SIGN_IN_REQUIRED : TRIP_SESSION_UNAVAILABLE}
          testId="trip-plan-unavailable"
        >
          {status === 401 ? (
            <ButtonLink href={`/login?next=${encodeURIComponent(`/trips/${tripId}`)}`} variant="primary">
              Sign in
            </ButtonLink>
          ) : (
            <ButtonLink href={replan ?? '/trips/plan'} variant="primary" data-testid="trip-plan-recovery">
              <Compass className="h-4 w-4" aria-hidden="true" />
              {replan ? 'Plan this trip again' : 'Start a new trip plan'}
            </ButtonLink>
          )}
          <ButtonLink href="/dashboard" variant="secondary">
            Go to dashboard
          </ButtonLink>
        </StateScreen>
      );
    }
    return (
      <StateScreen title="Trip plan could not be loaded" body={intentQuery.error instanceof Error ? intentQuery.error.message : 'Try again.'}>
        <Button onClick={() => void intentQuery.refetch()}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </StateScreen>
    );
  }
  if (!intent) return null;

  const evFactsMissing = isEv && !intent.evParams;
  const chargingUiState = plan
    ? deriveChargingUiState({ charging: plan.charging, energyAssessment: plan.energyAssessment, planningPolicy: plan.planningPolicy, vehicleInputsConfirmed: true })
    : null;
  const viability = deriveTripViability({
    isEv,
    facts,
    chargingUiState,
    plan,
  });
  const policy = plan ? resolvedPolicyDisplay(plan.planningPolicy) : null;
  const routeCoordinates = plan?.routePolylineGeoJson.coordinates ?? route?.geometry.coordinates;
  const liveHref = facts && (!isEv || plan)
    ? plannerLiveHref(tripId, intent.origin, intent.destination, { totalDistanceKm: facts.distanceKm, totalDurationMinutes: facts.durationMinutes })
    : null;
  const routeError = planQuery.isError ? planQuery.error : routeQuery.isError ? routeQuery.error : null;
  const loadingRoute = !routeError && !facts && (planQuery.isFetching || routeQuery.isFetching || (planRequest !== null && planQuery.isPending) || routeQuery.isPending);

  return (
    <div className="pb-16 text-slate-900">
      {/* Trip toolbar, sticky under the app shell header */}
      <header className="sticky top-16 z-30 border-b border-slate-200 bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={editPlanHref(tripId)}
              aria-label="Back to the planner"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-azure-700">
                {isEv ? 'Electric trip' : 'Trip'} · {intent.startDate}
              </p>
              <h1 className="truncate font-display text-lg font-semibold text-slate-900 sm:text-2xl">{routeTitle(intent)}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span role="status" aria-live="polite" className="sr-only text-xs text-slate-700 sm:not-sr-only" data-testid="share-status">
              {shareMessage}
            </span>
            <Button variant="secondary" size="sm" onClick={handleShare} disabled={isSharing}>
              {isSharing ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
              Share
            </Button>
            <ButtonLink href={editPlanHref(tripId)} variant="secondary" size="sm">
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              Edit plan
            </ButtonLink>
            {userId && facts && (!isEv || plan) && (save.data ? (
              <ButtonLink href={`/trips/${encodeURIComponent(save.data.id)}/summary`} variant="secondary" size="sm">View saved trip</ButtonLink>
            ) : (
              <Button variant="secondary" size="sm" isLoading={save.isPending} onClick={() => save.mutate()}>Save trip</Button>
            ))}
            {save.isError && <p role="alert" className="text-sm text-crimson-700">
              {save.error instanceof ApiError ? save.error.message : 'The trip could not be saved. Please try again.'}
            </p>}
            {liveHref && (
              viability.isDirectStartAllowed ? (
                <ButtonLink href={liveHref} variant="primary" size="sm" data-testid="start-live-trip-button">
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  {viability.actionLabel}
                </ButtonLink>
              ) : (
                <Button
                  variant={viability.level === 'critical' ? 'danger' : 'secondary'}
                  size="sm"
                  onClick={() => setIsViabilityDialogOpen(true)}
                  data-testid="viability-warning-button"
                >
                  {viability.level === 'critical' ? (
                    <OctagonAlert className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  )}
                  {viability.actionLabel}
                </Button>
              )
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {evFactsMissing && <Notice tone="warning">{EV_ITINERARY_FACTS_REQUIRED}</Notice>}

        {loadingRoute && <p role="status">Calculating the road distance and drive time…</p>}
        {planRequest && route && planQuery.isPending && <p role="status">Checking terrain, battery use and charging stops…</p>}
        {isEv && !loadingRoute && !routeError && (!planRequest || plan) && !viability.isDirectStartAllowed && (
          <Notice
            tone={viability.level === 'critical' ? 'critical' : 'warning'}
            title={viability.title}
            data-testid="trip-viability-banner"
            actions={
              <>
                <ButtonLink href={editPlanHref(tripId)} variant="secondary" size="sm">
                  <PencilLine className="h-4 w-4" aria-hidden="true" />
                  Edit plan
                </ButtonLink>
                <Button variant="ghost" size="sm" onClick={() => setIsViabilityDialogOpen(true)}>
                  Review safety notice
                </Button>
              </>
            }
          >
            <p>{viability.summary}</p>
            <p className="mt-1 text-xs opacity-90">{viability.description}</p>
          </Notice>
        )}

        {/* Facts strip */}
        <section aria-label="Trip summary" aria-busy={loadingRoute} data-testid="trip-facts">
          {routeError ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-card border border-crimson-600/30 bg-crimson-50 p-5" data-testid="trip-route-error">
              <p className="font-semibold text-slate-900">{route ? 'Energy and charging estimates are unavailable' : 'The route could not be planned'}</p>
              <p className="text-sm text-slate-700">{routeFailureMessage(routeError)}</p>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => void (planQuery.isError ? planQuery.refetch() : routeQuery.refetch())}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </Button>
                <ButtonLink href={editPlanHref(tripId)} variant="ghost">
                  Edit plan
                </ButtonLink>
              </div>
            </div>
          ) : null}
          {facts ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-slate-200 bg-slate-200 lg:grid-cols-5 [&>div:last-child:nth-child(odd)]:col-span-2 lg:[&>div:last-child:nth-child(odd)]:col-span-1">
              <Fact label="Distance" value={formatDistanceKm(facts.distanceKm)} note="Routing provider" />
              <Fact label="Drive time" value={formatDurationMinutes(facts.durationMinutes)} note="Without stops" />
              {facts.arrival && (
                <Fact
                  label="Battery on arrival"
                  value={facts.arrival.kind === 'ESTIMATE' ? `${facts.arrival.percent} %` : 'Runs out'}
                  note={facts.arrival.kind === 'ESTIMATE'
                    ? 'Without charging' + (policy ? ' · reserve ' + policy.minimumArrivalSocPercent.value + '%' : '')
                    : 'Charging needed on the way'}
                  tone={facts.arrival.kind === 'RUNS_OUT' ? 'critical' : undefined}
                />
              )}
              {facts.energyKwh !== null && <Fact label="Energy" value={`${facts.energyKwh} kWh`} note="Estimated" />}
              {facts.chargingRequirement && (
                <Fact
                  label="Charging"
                  value={needsChargeEstimate ? 'Needed (estimate)' : facts.chargingRequirement === 'REQUIRED' ? 'Needed' : facts.chargingRequirement === 'NOT_REQUIRED' ? 'Not needed' : 'Unknown'}
                  note={facts.chargingRequirement === 'UNKNOWN' ? 'Terrain not modelled' : 'From the energy estimate'}
                  tone={needsChargeEstimate || facts.chargingRequirement === 'REQUIRED' ? 'warning' : undefined}
                />
              )}
            </dl>
          ) : routeError ? null : (
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-slate-200 bg-slate-200 lg:grid-cols-5 [&>div:last-child:nth-child(odd)]:col-span-2 lg:[&>div:last-child:nth-child(odd)]:col-span-1" role="status" aria-label="Planning the route">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-surface p-4">
                  <div className="h-3 w-16 rounded-badge bg-slate-100" />
                  <div className="mt-2 h-6 w-20 rounded-badge bg-slate-100" />
                </div>
              ))}
            </div>
          )}
          {route && (
            <p className="mt-2 text-xs text-slate-500" data-testid="trip-route-provenance">
              {routeProvenanceText(route)} · Map tiles: {MAP_TILE_SOURCE}
            </p>
          )}
        </section>

        {route && <DiscoveryPanel onResults={setDiscovery} origin={intent.origin} destination={intent.destination} connectors={conditions?.supportedConnectors}/>}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="min-w-0 space-y-6">
            {/* EV without its driving conditions: ask for them instead of assuming any. */}
            {isEv && !evFactsMissing && !conditions && (
              <section aria-labelledby="conditions-heading" className="rounded-card border border-slate-200 bg-surface p-5 sm:p-6">
                <h2 id="conditions-heading" className="font-display text-lg font-semibold text-slate-900">
                  Check battery and charging
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  This plan was opened without its driving conditions. Enter them to estimate energy and find charging stations on the route.
                </p>
                <div className="mt-5">
                  <ConditionsForm onSubmit={applyConditions} />
                </div>
              </section>
            )}

            {chargingUiState && (
              <div data-testid="trip-charging">
                <ChargingPlanCard state={chargingUiState} needsChargeEstimate={needsChargeEstimate} plannerHref={editPlanHref(tripId)} />
              </div>
            )}

            {plan && (
              <section aria-labelledby="battery-heading" className="rounded-card border border-slate-200 bg-surface p-5 sm:p-6" data-testid="trip-battery">
                <h2 id="battery-heading" className="font-display text-lg font-semibold text-slate-900">
                  Battery and energy inputs
                </h2>
                <p className="mt-1 text-sm text-slate-700">What the estimate used, and where each value came from.</p>
                <dl className="mt-4 divide-y divide-slate-200">
                  {vehicleInputRows(plan.vehicleInputs).map((row) => (
                    <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                      <dt className="text-sm text-slate-700">{row.label}</dt>
                      <dd className="flex items-center gap-2">
                        <span className="font-mono text-sm tabular-nums text-slate-900">{row.value}</span>
                        <StatusBadge kind={row.assumed ? 'estimated' : 'sourced'} label={row.source} />
                      </dd>
                    </div>
                  ))}
                  {policy && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                      <dt className="text-sm text-slate-700">Arrival reserve</dt>
                      <dd className="flex items-center gap-2">
                        <span className="font-mono text-sm tabular-nums text-slate-900">{policy.minimumArrivalSocPercent.value} %</span>
                        <StatusBadge kind="estimated" label={policy.minimumArrivalSocPercent.sourceLabel} />
                      </dd>
                    </div>
                  )}
                </dl>
                {plan.energyAssessment?.terrain !== 'MODELLED' && (
                  <Notice tone="warning" className="mt-4">
                    Elevation data was unavailable. The estimate excludes climbs and downhill energy recovery.
                  </Notice>
                )}
              </section>
            )}
          </div>

          {/* Route map */}
          <section aria-labelledby="map-heading" className="min-w-0 overflow-hidden rounded-card border border-slate-200 bg-surface lg:sticky lg:top-36" data-testid="trip-map">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 id="map-heading" className="font-display text-lg font-semibold text-slate-900">
                Route map
              </h2>
              <p className="text-xs text-slate-500">Tiles: {MAP_TILE_SOURCE}</p>
            </div>
            <div className="relative">
              {routeCoordinates && routeCoordinates.length > 1 ? (
                <DynamicRouteMap discovery={discovery}
                  origin={intent.origin}
                  destination={intent.destination}
                  routeCoordinates={routeCoordinates}
                  chargingStops={chargingUiState?.kind === 'STOPS_PLANNED' ? plan?.chargingStops : undefined}
                  chargingCandidates={chargingUiState?.kind === 'COMPATIBILITY_UNKNOWN' ? chargingUiState.candidates : undefined}
                />
              ) : (
                <div className="flex h-[360px] items-center justify-center p-6 text-center sm:h-[440px] text-sm text-slate-500" role="status">
                  {routeError ? 'No route to show.' : 'The map appears once the route is planned.'}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Keyed so a plan made before the conditions were entered is not shown after they change. */}
        <ItinerarySection key={`${tripId}:${JSON.stringify(conditions)}`} sessionId={tripId} intent={intent} conditions={conditions} />
      </div>

      {/* Safety gating modal dialog for non-viable or unresolved itineraries */}
      <Dialog
        open={isViabilityDialogOpen}
        onClose={() => setIsViabilityDialogOpen(false)}
        aria-labelledby="viability-dialog-title"
        aria-describedby="viability-dialog-desc"
        initialFocusRef={dialogBackRef}
        data-testid="trip-viability-dialog"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                viability.level === 'critical' ? 'bg-crimson-100 text-crimson-600' : 'bg-amber-100 text-amber-700'
              )}
            >
              {viability.level === 'critical' ? (
                <OctagonAlert className="h-5 w-5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="viability-dialog-title" className="font-display text-lg font-semibold text-slate-900">
                {viability.title}
              </h2>
              {viability.subReason && (
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {viability.subReason.title}
                </p>
              )}
            </div>
          </div>

          <div id="viability-dialog-desc" className="space-y-3 text-sm text-slate-700">
            <p className="font-medium text-slate-900">{viability.summary}</p>
            <p>{viability.description}</p>

            {viability.recommendedActions.length > 0 && (
              <div className="rounded-card border border-slate-200 bg-surface-subtle p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Recommended actions before departure:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
                  {viability.recommendedActions.map((action, i) => (
                    <li key={i}>{action}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-card border border-amber-300/40 bg-amber-50/60 p-3 text-xs text-amber-900">
              <span className="font-semibold">Live Navigation Safety Notice:</span> Starting a live trip session initiates
              GPS location tracking and emergency SOS features. It does <strong>not</strong> establish that this route is
              physically reachable on your current battery, and provides GPS telemetry only, not turn-by-turn navigation. You
              remain responsible for independently assessing route safety, road conditions, and adequate charging arrangements before driving.
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              ref={dialogBackRef}
              variant="secondary"
              onClick={() => setIsViabilityDialogOpen(false)}
              data-testid="viability-dialog-back-button"
            >
              Back to plan
            </Button>
            <ButtonLink
              href={editPlanHref(tripId)}
              variant="ghost"
              onClick={() => setIsViabilityDialogOpen(false)}
            >
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              Edit plan
            </ButtonLink>
            {liveHref && (
              <ButtonLink
                href={liveHref}
                variant={viability.level === 'critical' ? 'danger' : 'primary'}
                onClick={() => setIsViabilityDialogOpen(false)}
                data-testid="viability-acknowledge-proceed"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                {viability.acknowledgeButtonLabel}
              </ButtonLink>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

/** "Plan this trip again" from names carried in a dashboard link, when present. */
function replanFromLink(params: { get(name: string): string | null }): string | null {
  const from = params.get('originName');
  const to = params.get('destName');
  return from && to ? wizardPrefillHref(from, to) : null;
}

function Fact({ label, value, note, tone }: { label: string; value: string; note: string; tone?: 'warning' | 'critical' }) {
  return (
    <div className="bg-surface p-4">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-1 font-mono text-xl font-medium tabular-nums ${tone === 'critical' ? 'text-crimson-700' : tone === 'warning' ? 'text-amber-700' : 'text-slate-900'}`}>{value}</dd>
      <dd className="mt-0.5 text-xs text-slate-500">{note}</dd>
    </div>
  );
}

function StateScreen({ title, body, busy, testId, children }: { title: string; body?: string; busy?: boolean; testId?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center" role={busy ? 'status' : undefined} aria-busy={busy} data-testid={testId}>
      <h1 className="font-display text-display-3 font-semibold text-slate-900">{title}</h1>
      {body && <p className="mt-2 text-sm text-slate-700">{body}</p>}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{children}</div>
    </div>
  );
}

export default function TripResultsPage() {
  const { user } = useAuth();
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex min-h-[60vh] items-center justify-center" role="status">
          <h1 className="font-display text-display-3 font-semibold text-slate-900">Loading your trip plan</h1>
        </div>
      }
    >
      <TripResultsContent key={user?.id ?? 'guest'} />
    </React.Suspense>
  );
}
