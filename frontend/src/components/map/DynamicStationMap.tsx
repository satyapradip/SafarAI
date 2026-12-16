'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { MapSkeleton } from './MapSkeleton';
import { ChargingStationDto } from '@safarai/types';

const StationLocatorMap = dynamic(
  () => import('./StationLocatorMap').then((mod) => mod.StationLocatorMap),
  {
    ssr: false,
    loading: () => <MapSkeleton />,
  }
);

interface DynamicStationMapProps {
  discovery?: import('@safarai/types').DiscoveryItem[];
  stations: ChargingStationDto[];
  selectedStationId?: string | null;
  onSelectStation?: (station: ChargingStationDto) => void;
  /** Required: the station map has no default location. */
  center: [number, number];
  zoom?: number;
}

export function DynamicStationMap(props: DynamicStationMapProps) {
  return <StationLocatorMap {...props} />;
}
