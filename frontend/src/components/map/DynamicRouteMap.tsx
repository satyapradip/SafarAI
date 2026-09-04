'use client';

import dynamic from 'next/dynamic';
import { MapSkeleton } from './MapSkeleton';
import React from 'react';
import { ChargingStopRecommendation } from '@safarai/types';

interface DynamicRouteMapProps {
  origin?: { latitude: number; longitude: number; name?: string };
  destination?: { latitude: number; longitude: number; name?: string };
  routeCoordinates?: [number, number][];
  chargingStops?: ChargingStopRecommendation[];
  arrivalSocPercent?: number;
  onSelectPoint?: (type: 'origin' | 'destination', coords: { latitude: number; longitude: number; name: string }) => void;
}

const DynamicLeafletRouteMap = dynamic(
  () => import('./LeafletRouteMap'),
  {
    ssr: false,
    loading: () => <MapSkeleton />,
  }
);

export function DynamicRouteMap(props: DynamicRouteMapProps) {
  return <DynamicLeafletRouteMap {...props} />;
}
