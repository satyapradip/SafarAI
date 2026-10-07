'use client';

import dynamic from 'next/dynamic';
import { MapSkeleton } from './MapSkeleton';
import React from 'react';
import { ChargingStopRecommendation } from '@safarai/types';

import { ItineraryMapStop } from './LeafletRouteMap';

interface DynamicRouteMapProps {
  origin?: { latitude: number; longitude: number; name?: string };
  destination?: { latitude: number; longitude: number; name?: string };
  routeCoordinates?: [number, number][];
  chargingStops?: ChargingStopRecommendation[];
  arrivalSocPercent?: number;
  onSelectPoint?: (type: 'origin' | 'destination', coords: { latitude: number; longitude: number; name: string }) => void;
  itineraryStops?: ItineraryMapStop[];
  activeItineraryItem?: { latitude: number; longitude: number; title?: string } | null;
  followVehicle?: boolean;
  defaultStyle?: 'light' | 'dark' | 'satellite';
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
