'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowUpRight, MapPin, RefreshCw } from 'lucide-react';
import {
  discoveryResultSchema,
  reportStationSchema,
  type ConnectorType,
  type DiscoveryPoint,
  type DiscoveryRequest,
  type DiscoveryItem,
} from '@safarai/types';
import { ApiError, apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';

type Kind = DiscoveryRequest['kind'];
const categories: Record<Kind, string> = {
  chargers: 'Chargers',
  tourist_attraction: 'Places to visit',
  restaurant: 'Food',
  lodging: 'Stays',
  hospital: 'Hospitals',
};
const point = ({ latitude, longitude }: DiscoveryPoint) => ({ latitude, longitude });
const field =
  'rounded-control border border-slate-300 bg-surface px-3 py-2 text-sm text-slate-900 min-h-11';
interface Props {
  onResults?: (items: DiscoveryItem[]) => void;
  origin: DiscoveryPoint;
  destination?: DiscoveryPoint;
  connectors?: ConnectorType[];
}

function Place({
  item,
  route,
  charging,
}: {
  item: DiscoveryItem;
  route: boolean;
  charging: boolean;
}) {
  const href =
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(item.latitude + ',' + item.longitude);
  return (
    <li className="space-y-1 p-4 text-sm text-slate-700">
      {item.snapshotDate && (
        <p className="font-semibold text-amber-900">Historical listing · 26 Oct 2025</p>
      )}
      <a
        className="flex items-center justify-between gap-3 font-semibold text-slate-900 hover:underline"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="min-w-0 break-words">
          {item.name}
          <span className="sr-only"> in Google Maps</span>
        </span>
        <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0" />
      </a>
      {route && item.alongMeters !== null && (
        <p>{item.alongMeters.toLocaleString()} m along the map line</p>
      )}
      {item.roadMeters !== null && (
        <p className="font-medium text-slate-900">
          {item.roadMeters.toLocaleString()} m by road · {item.roadMinutes} min{' '}
          {route ? 'round trip from route' : ''}
        </p>
      )}
      <p>
        {item.distanceMeters.toLocaleString()} m straight line{' '}
        {route ? 'from route' : 'from search centre'}
      </p>
      {charging && (
        <>
          <p>
            {item.connectors.join(' · ') || 'Plug unknown'}
            {item.powerKw !== null && ' · up to ' + item.powerKw + ' kW'}
          </p>
          <p>
            {item.status === 'UNKNOWN'
              ? 'Availability unknown'
              : 'Site report (any plug) · ' +
                item.status.toLowerCase() +
                ' at ' +
                new Date(item.observedAt!).toLocaleString()}
          </p>
        </>
      )}
      <p className="text-xs text-slate-600">
        {item.source} · Retrieved {new Date(item.fetchedAt).toLocaleString()}
      </p>
    </li>
  );
}

function discoveryError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.statusCode === 404)
      return 'Search is missing from this API deployment. Check that the app and backend versions match.';
    if (error.statusCode === 429)
      return 'Too many searches. Wait a minute before trying again.';
    if (error.statusCode === 401 || error.statusCode === 403)
      return 'Search access was denied. Check your sign-in or preview access.';
    if (error.statusCode === 0)
      return 'The search could not reach the server. Check your connection and retry.';
    if (error.statusCode === 400 || error.statusCode === 422)
      return 'Search could not use these locations or filters. Check your selections and retry.';
    if (error.code === 'ROUTE_PROVIDER_UNAVAILABLE' || error.code === 'PROVIDER_NOT_CONFIGURED')
      return 'Route data is unavailable. Try a nearby search or retry this route later.';
  }
  return 'Search unavailable. Try Refresh in a moment.';
}

export function DiscoveryPanel({ origin, destination, connectors = [], onResults }: Props) {
  const [kind, setKind] = useState<Kind>('chargers');
  const [radiusKm, setRadius] = useState(25);
  const [showAll, setShowAll] = useState(false);
  const request: DiscoveryRequest = {
    origin: point(origin),
    destination: destination && point(destination),
    radiusKm,
    kind,
    connectors: kind === 'chargers' ? connectors : [],
  };
  const search = useQuery({
    queryKey: ['discovery', request],
    queryFn: async ({ signal }) =>
      discoveryResultSchema.parse(
        await apiClient<unknown>('/stations/discover', {
          method: 'POST',
          body: JSON.stringify(request),
          signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
        })
      ),
    staleTime: 60000,
    gcTime: 120000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const data = search.isError ? undefined : search.data;
  useEffect(() => {
    onResults?.(data ? [...data.items, ...(data.unverifiedPlugs ?? [])] : []);
    return () => onResults?.([]);
  }, [data, onResults]);
  const charging = kind === 'chargers';
  const hasHistory = data?.items.some((item) => item.snapshotDate);
  const hasCurrent = data?.items.some((item) => !item.snapshotDate);
  return (
    <section
      aria-label="Explore places"
      className="rounded-card border border-slate-200 bg-surface p-4 sm:p-6 space-y-4 text-slate-900"
      data-testid="discovery"
    >
      <div className="flex flex-wrap items-center gap-3">
        <MapPin aria-hidden className="h-5 w-5" />
        <h2 className="mr-auto font-display text-lg font-semibold">
          {destination ? 'Along your route' : 'Near your search location'}
        </h2>
        <select
          aria-label="Search radius"
          className={field}
          value={radiusKm}
          onChange={(e) => {
            setRadius(Number(e.target.value));
            setShowAll(false);
          }}
        >
          {[5, 10, 25, 50]
            .filter((n) => !destination || n <= 25)
            .map((n) => (
              <option key={n} value={n}>
                Within {n} km
              </option>
            ))}
        </select>
        <Button
          variant="secondary"
          size="sm"
          disabled={search.isFetching}
          onClick={() => void search.refetch()}
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Refresh
        </Button>
      </div>
      {(kind !== 'chargers' || data?.placesEnabled) && (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(categories) as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              className="rounded-full border border-slate-300 px-4 min-h-11 text-sm font-medium aria-pressed:bg-azure-700 aria-pressed:text-white"
              onClick={() => {
                setKind(k);
                setShowAll(false);
              }}
            >
              {categories[k]}
            </button>
          ))}
        </div>
      )}
      <p className="text-sm text-slate-700">
        {destination
          ? 'Search samples the route. Gaps are possible. '
          : 'Listings may be incomplete. '}
        {charging &&
          'These are possible stops. Confirm access, plug and availability with the operator before relying on one.'}
        {charging &&
          connectors.length > 0 &&
          ' Selected plugs: ' + connectors.join(', ') + '.'}
      </p>
      {search.isFetching && (
        <p role="status">Checking {categories[kind].toLowerCase()} and driving distances…</p>
      )}
      {search.isError && <p role="alert">{discoveryError(search.error)}</p>}
      {data && !search.isError && (
        <>
          {data.sources.length > 0 && (
            <p className="text-sm text-slate-700">Sources that responded: {data.sources.join(', ')}</p>
          )}
          {hasHistory && (
            <p className="rounded-control border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              {hasCurrent
                ? 'Historical results follow other listings. '
                : 'Only historical results were found. '}
              Their pins may be approximate. Check the operator’s app before travelling.
              {destination && ' Historical listings do not count toward route coverage.'}
            </p>
          )}
          {data.largestGapKm !== null && data.largestGapKm > 0 && (
            <p className="rounded-control border border-slate-300 px-4 py-3 font-medium">
              {hasHistory
                ? 'Longest gap excluding historical listings'
                : 'Longest gap in these results'}{' '}
              · about {data.largestGapKm} km along the map line. Unplaced listings are excluded.
              Check other charging options before leaving.
            </p>
          )}
          {!!data.failedSources.length && (
            <p role="status">
              Incomplete results. Some requests failed for {data.failedSources.join(', ')}.
            </p>
          )}
          {!data.sources.length ? (
            <p>There is no responding source for this search.</p>
          ) : !data.items.length ? (
            <p>
              {charging && connectors.length
                ? 'No reported matches for ' + connectors.join(', ') + ' in these results.'
                : 'No matches from ' + data.sources.join(', ') + '. Try another location or radius.'}
            </p>
          ) : (
            <>
              {charging && connectors.length > 0 && (
                <h3 className="font-semibold">Reported plug matches</h3>
              )}
              <ul className="grid divide-y divide-slate-200 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.slice(0, showAll ? 50 : 3).map((item) => (
                  <Place
                    key={[item.name, item.latitude, item.longitude].join('/')}
                    item={item}
                    charging={charging}
                    route={!!destination}
                  />
                ))}
              </ul>
              {data.items.length > 3 && (
                <Button
                  variant="secondary"
                  onClick={() => setShowAll(!showAll)}
                  aria-expanded={showAll}
                >
                  {showAll ? 'Show less' : 'View ' + data.items.length + ' results'}
                </Button>
              )}
            </>
          )}
          {charging && !!data.unverifiedPlugs?.length && (
            <details className="rounded-control border border-amber-300 bg-amber-50 p-4 text-amber-950">
              <summary className="cursor-pointer font-semibold">
                Plug type unknown ({data.unverifiedPlugs.length})
              </summary>
              <p className="mt-2 text-sm">
                Check the plug with the operator. These locations are excluded from charging plans and route coverage.
              </p>
              <ul className="grid divide-y divide-amber-200 sm:grid-cols-2 lg:grid-cols-3">
                {data.unverifiedPlugs.map((item) => (
                  <Place key={[item.name, item.latitude, item.longitude].join('/')}
                    item={item} charging route={!!destination} />
                ))}
              </ul>
            </details>
          )}
          <div className="flex flex-wrap gap-3 text-xs text-slate-600 underline">
            {data.sources.includes('Open Charge Map') && (
              <a
                href="https://openchargemap.org/site/about/dataproviders"
                target="_blank"
                rel="noreferrer"
              >
                Open Charge Map contributors (CC BY 4.0)
              </a>
            )}
            {hasHistory && (
              <a
                href="https://ev-charging-stations-api.vercel.app/status"
                target="_blank"
                rel="noreferrer"
              >
                Bureau of Energy Efficiency, Ministry of Power, Government of India · EV Public
                Charging Stations Data through 26 October 2025 · Unofficial republication
              </a>
            )}
            {data.sources.includes('OpenStreetMap') && (
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                © OpenStreetMap contributors (ODbL)
              </a>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function SuggestStation() {
  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      const raw = Object.fromEntries(form);
      const report = reportStationSchema.parse({
        name: raw.name,
        latitude: Number(raw.latitude),
        longitude: Number(raw.longitude),
        publicAccess: raw.access === 'on',
      });
      await apiClient('/stations/reports', { method: 'POST', body: JSON.stringify(report) });
    },
    retry: false,
  });
  return (
    <details className="rounded-card border border-slate-200 bg-surface p-4">
      <summary className="cursor-pointer font-semibold">Suggest a missing public charger</summary>
      {mutation.isSuccess ? (
        <p role="status">Thanks. The location is awaiting review.</p>
      ) : (
        <form
          className="mt-4 grid gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate(new FormData(e.currentTarget));
          }}
        >
          <p>
            Only submit public station details. Leave out personal names, phone numbers and home
            addresses.
          </p>
          <label className="grid gap-1">
            Station or operator name
            <input required className={field} name="name" minLength={3} maxLength={120} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['latitude', 'longitude'] as const).map((k) => (
              <label className="grid gap-1" key={k}>
                Station {k}
                <input
                  required
                  type="number"
                  step="any"
                  min={k === 'latitude' ? -90 : -180}
                  max={k === 'latitude' ? 90 : 180}
                  className={field}
                  name={k}
                />
              </label>
            ))}
          </div>
          <label>
            <input required type="checkbox" name="access" /> This station is open to the public.
          </label>
          {mutation.isError && (
            <p role="alert">Could not submit. Check the details and try again later.</p>
          )}
          <Button type="submit" isLoading={mutation.isPending} disabled={mutation.isPending}>
            Submit for review
          </Button>
        </form>
      )}
    </details>
  );
}
