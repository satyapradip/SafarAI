'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import type { ChargingStationDto } from '@safarai/types';
import { Card } from '@/components/ui/card';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { describeStationAvailability, type AvailabilityTone } from '@/lib/station-availability';
import {
  CONNECTOR_LABELS,
  LISTING_STATUS_LABELS,
  LISTING_STATUS_NOTE,
  SOURCE_TYPE_LABELS,
  dateTimeLabel,
  powerLabel,
  stationDetailsHref,
  stationVerification,
  straightLineDistanceLabel,
  tariffLabel,
} from '@/lib/station-display';

interface StationCardProps {
  station: ChargingStationDto;
  isSelected?: boolean;
  /** Highlights the station on the map. */
  onSelect?: (station: ChargingStationDto) => void;
}

export const AVAILABILITY_BADGE_TONES: Readonly<Record<AvailabilityTone, BadgeTone>> = {
  unknown: 'neutral',
  available: 'positive',
  occupied: 'warning',
  problem: 'critical',
};

/**
 * One station in the list. Listed status, verification and live availability are separate badges; no
 * booking or reservation action is offered (a SafarAI hold is not a charger reservation).
 */
export function StationCard({ station, isSelected, onSelect }: StationCardProps) {
  // Availability from the canonical section only; the legacy availableSlots field is not read.
  const availability = describeStationAvailability(station.availability);
  const verification = stationVerification(station);
  const distance = straightLineDistanceLabel(station.distanceMeters);
  const fetched = dateTimeLabel(station.provenance.fetchedAt);
  const headingId = `station-${station.id}-name`;

  return (
    <Card
      variant={isSelected ? 'raised' : 'surface'}
      className={isSelected ? 'p-4 sm:p-5 ring-2 ring-azure-500/40' : 'p-4 sm:p-5'}
      aria-labelledby={headingId}
      data-testid="station-card"
      data-selected={isSelected ? 'true' : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={headingId} className="font-display text-base font-semibold leading-snug text-slate-900">
            <Link href={stationDetailsHref(station.id)} className="hover:text-azure-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 rounded-sm">
              {station.name}
            </Link>
          </h3>
          <p className="text-sm text-slate-700">{station.networkName}</p>
        </div>
        {distance && <span className="text-xs text-slate-600 whitespace-nowrap">{distance}</span>}
      </div>

      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span className="line-clamp-2">{station.address}</span>
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge tone={AVAILABILITY_BADGE_TONES[availability.tone]} data-testid="station-card-availability">
          {availability.label}
        </Badge>
        <Badge tone="neutral" title={LISTING_STATUS_NOTE}>
          {LISTING_STATUS_LABELS[station.status]}
        </Badge>
        <Badge tone={verification.kind === 'VERIFIED' ? 'info' : 'warning'} data-testid="station-card-verification">
          {verification.label}
        </Badge>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-600">Max power</dt>
          <dd className="font-medium text-slate-900">{powerLabel(station.maxPowerKw)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Lowest tariff</dt>
          <dd className="font-medium text-slate-900">{tariffLabel(station.tariffPerKwh)}</dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-xs text-slate-600">Connectors</dt>
          <dd className="font-medium text-slate-900">
            {station.connectorTypes.length === 0
              ? 'Not reported'
              : station.connectorTypes.map((c) => CONNECTOR_LABELS[c]).join(', ')}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-slate-600" data-testid="station-card-source">
        Source: {SOURCE_TYPE_LABELS[station.provenance.sourceType]} · {station.provenance.sourceName}
        {fetched && <> · record stored {fetched}</>}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <Link
          href={stationDetailsHref(station.id)}
          className="inline-flex h-10 items-center rounded-control px-3 text-sm font-semibold text-azure-700 hover:bg-azure-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
          aria-describedby={headingId}
        >
          View station details
        </Link>
        {onSelect && (
          <Button
            variant="ghost"
            size="md"
            onClick={() => onSelect(station)}
            aria-pressed={Boolean(isSelected)}
            aria-describedby={headingId}
          >
            {isSelected ? 'Shown on map' : 'Show on map'}
          </Button>
        )}
      </div>
    </Card>
  );
}
