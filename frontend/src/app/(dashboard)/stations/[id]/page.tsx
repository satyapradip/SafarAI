'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ExternalLink, MapPin, Navigation } from 'lucide-react';
import { dataAgeDisplay, type ChargingStationDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { StationDetailSkeleton } from '@/components/ui/skeletons/StationDetailSkeleton';
import { AVAILABILITY_BADGE_TONES } from '@/components/station/StationCard';
import { describeStationAvailability } from '@/lib/station-availability';
import {
  BOOKING_CAPABILITY_LABELS,
  CONNECTOR_LABELS,
  LISTING_STATUS_LABELS,
  LISTING_STATUS_NOTE,
  NOT_REPORTED,
  SOURCE_TYPE_LABELS,
  dateTimeLabel,
  isStationIdShape,
  openStreetMapHref,
  planTripToStationHref,
  powerLabel,
  quantityLabel,
  stationLoadFailure,
  stationVerification,
  tariffLabel,
} from '@/lib/station-display';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'loaded'; station: ChargingStationDto }
  | { kind: 'not-found' }
  | { kind: 'failed' };

/** Copy for availability no source reports (DOCS/PAGES.md §7.7). */
const AVAILABILITY_NOT_REPORTED = "Availability isn't currently reported by the source.";

function BackToStations() {
  return (
    <Link
      href="/stations"
      className="inline-flex h-10 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-slate-700 hover:text-azure-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to charging stations
    </Link>
  );
}

/** A labelled fact; an unknown value reads "Not reported". */
function Fact({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div data-testid={testId}>
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className="text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

/**
 * Charging station details (Charging Stations phase). Only fields the API returned are shown, each unknown
 * one as unknown. Listed status, verified station information and live availability are separate sections.
 * There is no reservation action: SafarAI cannot reserve a charger, and a SafarAI hold is not one.
 */
export default function StationDetailsPage() {
  const params = useParams<{ id: string }>();
  const stationId = typeof params?.id === 'string' ? params.id : '';
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  const load = useCallback(async () => {
    // An id that cannot name a station is "not found" without a request.
    if (!isStationIdShape(stationId)) {
      setState({ kind: 'not-found' });
      return;
    }
    setState({ kind: 'loading' });
    try {
      const station = await apiClient<ChargingStationDto>(`/stations/${stationId}`);
      setState({ kind: 'loaded', station });
    } catch (err) {
      setState({ kind: stationLoadFailure(err) === 'NOT_FOUND' ? 'not-found' : 'failed' });
    }
  }, [stationId]);

  useEffect(() => {
    load();
  }, [load]);

  if (state.kind === 'loading') {
    return (
      <div className="space-y-6">
        <BackToStations />
        <PageHeader title="Charging station" description="Loading station details…" />
        <StationDetailSkeleton />
      </div>
    );
  }

  if (state.kind === 'not-found') {
    return (
      <div className="space-y-6">
        <BackToStations />
        <PageHeader title="Charging station not found" />
        <EmptyState
          title="SafarAI has no station with this link"
          description="It may have been removed, or the link is incomplete."
          actions={<ButtonLink href="/stations" variant="secondary">Search charging stations</ButtonLink>}
          data-testid="station-not-found"
        />
      </div>
    );
  }

  if (state.kind === 'failed') {
    return (
      <div className="space-y-6">
        <BackToStations />
        <PageHeader title="Charging station" />
        <ErrorState
          title="Station details could not be loaded"
          description="Nothing is shown in their place. Check your connection and try again."
          actions={<Button variant="secondary" onClick={load}>Try again</Button>}
          data-testid="station-load-failed"
        />
      </div>
    );
  }

  const { station } = state;
  const now = new Date();
  const availability = describeStationAvailability(station.availability);
  const availabilityObservedAt = station.availability.provenance?.observedAt ?? null;
  const availabilityAge = availabilityObservedAt ? dataAgeDisplay(availabilityObservedAt, now, 'OBSERVED') : null;
  const verification = stationVerification(station);
  const osmHref = openStreetMapHref(station.latitude, station.longitude);
  const hasReviews = typeof station.averageRating === 'number' && (station.totalReviews ?? 0) > 0;

  return (
    <div className="space-y-6">
      <BackToStations />

      <PageHeader
        eyebrow={station.networkName}
        title={station.name}
        description={
          <span className="inline-flex items-start gap-1.5">
            <MapPin className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{station.address}</span>
          </span>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Badge tone="neutral" title={LISTING_STATUS_NOTE} data-testid="station-listing-status">
          {LISTING_STATUS_LABELS[station.status]}
        </Badge>
        <Badge tone={verification.kind === 'VERIFIED' ? 'info' : 'warning'} data-testid="station-verification">
          {verification.label}
        </Badge>
      </div>

      {verification.kind === 'TEST_FIXTURE' && (
        <Notice tone="warning" title="Test record" data-testid="station-test-fixture">
          This record was created for testing. It is not real station data; do not plan a charge around it.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5" aria-labelledby="station-availability-heading">
          <h2 id="station-availability-heading" className="font-display text-lg font-semibold text-slate-900">
            Live availability
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={AVAILABILITY_BADGE_TONES[availability.tone]} data-testid="station-availability">
              {availability.label}
            </Badge>
          </div>
          {station.availability.state === 'UNKNOWN' ? (
            <p className="text-sm text-slate-700">{AVAILABILITY_NOT_REPORTED}</p>
          ) : (
            <p className="text-sm text-slate-700" data-testid="station-availability-source">
              Reported by {availability.source ?? 'an unnamed source'}
              {availabilityAge && <> · {availabilityAge}</>}
              {station.availability.freshness !== 'FRESH' && <> · not current</>}
            </p>
          )}
          <p className="text-xs text-slate-600">{LISTING_STATUS_NOTE}</p>
        </Card>

        <Card className="space-y-3 p-5" aria-labelledby="station-booking-heading">
          <h2 id="station-booking-heading" className="font-display text-lg font-semibold text-slate-900">
            Booking
          </h2>
          <p className="text-sm font-medium text-slate-900" data-testid="station-booking-capability">
            {BOOKING_CAPABILITY_LABELS[station.bookingCapability]}
          </p>
          <p className="text-sm text-slate-700">
            SafarAI cannot reserve a charger or start a charging session. Check with the operator before you rely on
            this station.
          </p>
        </Card>
      </div>

      <Card className="p-5" aria-labelledby="station-connectors-heading">
        <h2 id="station-connectors-heading" className="font-display text-lg font-semibold text-slate-900">
          Connectors
        </h2>
        {station.connectors.length === 0 ? (
          <p className="mt-2 text-sm text-slate-700" data-testid="station-connectors-unknown">
            No connector information is recorded for this station.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm" data-testid="station-connectors">
              <caption className="sr-only">Connectors recorded for {station.name}</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-600">
                  <th scope="col" className="py-2 pr-4 font-medium">Type</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Power</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Quantity</th>
                  <th scope="col" className="py-2 font-medium">Tariff</th>
                </tr>
              </thead>
              <tbody>
                {station.connectors.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="py-2 pr-4 font-medium text-slate-900">{CONNECTOR_LABELS[c.connectorType]}</th>
                    <td className="py-2 pr-4 text-slate-800">{powerLabel(c.powerKw)}</td>
                    <td className="py-2 pr-4 text-slate-800">{quantityLabel(c.quantity)}</td>
                    <td className="py-2 text-slate-800">{tariffLabel(c.tariffPerKwh)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-600">
          Station maximum power: {powerLabel(station.maxPowerKw)}. Amenities, opening hours and photos are not recorded.
        </p>
      </Card>

      <Card className="p-5" aria-labelledby="station-record-heading">
        <h2 id="station-record-heading" className="font-display text-lg font-semibold text-slate-900">
          About this record
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Fact label="Source" testId="station-source">
            {SOURCE_TYPE_LABELS[station.provenance.sourceType]} · {station.provenance.sourceName}
          </Fact>
          <Fact label="Verification" testId="station-last-verified">
            {verification.kind === 'VERIFIED'
              ? `Verified ${dateTimeLabel(verification.verifiedAt) ?? verification.verifiedAt}`
              : verification.label}
          </Fact>
          <Fact label="Stored in SafarAI">{dateTimeLabel(station.provenance.fetchedAt) ?? NOT_REPORTED}</Fact>
          <Fact label="Last updated by the source">{dateTimeLabel(station.provenance.observedAt) ?? NOT_REPORTED}</Fact>
          <Fact label="Record created">{dateTimeLabel(station.createdAt) ?? NOT_REPORTED}</Fact>
          <Fact label="Record last changed" testId="station-record-changed">
            {dateTimeLabel(station.updatedAt) ?? NOT_REPORTED}
            <span className="block text-xs font-normal text-slate-600">A change to the record, not a verification.</span>
          </Fact>
          <Fact label="Source confidence">
            {typeof station.provenance.confidence === 'number' ? `${Math.round(station.provenance.confidence * 100)}%` : NOT_REPORTED}
          </Fact>
          <Fact label="User reviews">
            {hasReviews ? `${station.averageRating} average from ${station.totalReviews} (user-reported)` : 'None'}
          </Fact>
        </dl>
      </Card>

      <Card className="space-y-3 p-5" aria-labelledby="station-actions-heading">
        <h2 id="station-actions-heading" className="font-display text-lg font-semibold text-slate-900">
          Getting there
        </h2>
        <div className="flex flex-wrap gap-3">
          {osmHref ? (
            <a
              href={osmHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-control border border-slate-200 bg-surface px-4 text-sm font-medium text-slate-900 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
              data-testid="station-osm-link"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              View on OpenStreetMap
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : (
            <p className="text-sm text-slate-700" data-testid="station-no-coordinates">
              The recorded location cannot be shown on a map.
            </p>
          )}
          <ButtonLink href={planTripToStationHref(station)} variant="primary" data-testid="station-plan-trip">
            <Navigation className="h-4 w-4" aria-hidden="true" />
            Plan a trip here
          </ButtonLink>
        </div>
        <p className="text-xs text-slate-600">
          The map opens at the station&apos;s recorded coordinates. The planner starts with this station&apos;s address as
          search text; you still choose the destination from place search, and charging stops on the route are
          suggestions, not confirmed stops.
        </p>
      </Card>
    </div>
  );
}
