'use client';

import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { ChargingStopRecommendation } from '@safarai/types';
import { MapPin, Flag } from 'lucide-react';

interface LeafletRouteMapProps {
  origin?: { latitude: number; longitude: number; name?: string };
  destination?: { latitude: number; longitude: number; name?: string };
  routeCoordinates?: [number, number][]; // [longitude, latitude]
  chargingStops?: ChargingStopRecommendation[];
  arrivalSocPercent?: number;
}

// Auto fit map bounds hook
function MapBoundsAdjuster({
  coordinates,
  origin,
  destination,
}: {
  coordinates?: [number, number][];
  origin?: { latitude: number; longitude: number };
  destination?: { latitude: number; longitude: number };
}) {
  const map = useMap();

  useEffect(() => {
    if (coordinates && coordinates.length > 1) {
      const bounds = L.latLngBounds(coordinates.map(([lon, lat]) => [lat, lon]));
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    } else if (origin && destination) {
      const bounds = L.latLngBounds([
        [origin.latitude, origin.longitude],
        [destination.latitude, destination.longitude],
      ]);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    } else if (origin) {
      map.setView([origin.latitude, origin.longitude], 12);
    }
  }, [map, coordinates, origin, destination]);

  return null;
}

// Custom DivIcons for crisp styling
const createOriginIcon = () =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #10b981; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 15px rgba(16,185,129,0.7); border: 2px solid #ffffff;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });

const createDestinationIcon = () =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #06b6d4; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 15px rgba(6,182,212,0.7); border: 2px solid #ffffff;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });

const createChargerIcon = (powerKw: number) =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #f59e0b; color: #000000; width: 38px; height: 38px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; box-shadow: 0 0 20px rgba(245,158,11,0.8); border: 2px solid #ffffff; font-weight: 800; font-size: 9px; line-height: 1;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      <span>${powerKw}k</span>
    </div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -19],
  });

export default function LeafletRouteMap({
  origin,
  destination,
  routeCoordinates,
  chargingStops = [],
  arrivalSocPercent,
}: LeafletRouteMapProps) {
  // Convert [lon, lat] coordinates to Leaflet [lat, lon]
  const polylinePositions = useMemo(() => {
    if (!routeCoordinates || routeCoordinates.length === 0) return [];
    return routeCoordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
  }, [routeCoordinates]);

  // Determine polyline color based on arrival battery health
  const polylineColor = useMemo(() => {
    if (arrivalSocPercent === undefined) return '#10b981';
    if (arrivalSocPercent < 15) return '#f43f5e'; // Red alert
    if (arrivalSocPercent < 25) return '#f59e0b'; // Amber warning
    return '#10b981'; // Healthy green
  }, [arrivalSocPercent]);

  const defaultCenter: [number, number] = origin
    ? [origin.latitude, origin.longitude]
    : [19.076, 72.8777]; // Default Mumbai Center

  return (
    <div className="w-full h-full min-h-[450px] relative rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
      <MapContainer
        center={defaultCenter}
        zoom={11}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        {/* Dark Matter CartoDB Basemap for high-contrast futuristic EV aesthetic */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          maxZoom={19}
        />

        <MapBoundsAdjuster
          coordinates={routeCoordinates}
          origin={origin}
          destination={destination}
        />

        {/* Origin Marker */}
        {origin && (
          <Marker
            position={[origin.latitude, origin.longitude]}
            icon={createOriginIcon()}
          >
            <Popup className="dark-popup">
              <div className="p-2 text-slate-900">
                <div className="font-bold text-xs text-emerald-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> Start Location
                </div>
                <div className="text-xs font-medium text-slate-800 mt-1">
                  {origin.name || `${origin.latitude.toFixed(4)}, ${origin.longitude.toFixed(4)}`}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Destination Marker */}
        {destination && (
          <Marker
            position={[destination.latitude, destination.longitude]}
            icon={createDestinationIcon()}
          >
            <Popup className="dark-popup">
              <div className="p-2 text-slate-900">
                <div className="font-bold text-xs text-cyan-600 flex items-center gap-1">
                  <Flag className="w-3.5 h-3.5" /> Destination
                </div>
                <div className="text-xs font-medium text-slate-800 mt-1">
                  {destination.name || `${destination.latitude.toFixed(4)}, ${destination.longitude.toFixed(4)}`}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Route Polyline */}
        {polylinePositions.length > 0 && (
          <>
            {/* Outer Glow Polyline */}
            <Polyline
              positions={polylinePositions}
              pathOptions={{
                color: polylineColor,
                weight: 8,
                opacity: 0.25,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
            {/* Main Crisp Polyline */}
            <Polyline
              positions={polylinePositions}
              pathOptions={{
                color: polylineColor,
                weight: 4,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </>
        )}

        {/* Recommended Charging Stations along Route Corridor */}
        {chargingStops.map((stop) => (
          <Marker
            key={stop.stationId}
            position={[stop.latitude, stop.longitude]}
            icon={createChargerIcon(stop.chargerPowerKw)}
          >
            <Popup className="dark-popup">
              <div className="p-2 text-slate-900 min-w-[200px]">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                    Charging Stop
                  </span>
                  <span className="text-xs font-bold text-slate-700">{stop.chargerPowerKw} kW</span>
                </div>
                <div className="font-bold text-xs text-slate-900 mt-1.5">{stop.stationName}</div>
                <div className="text-[11px] text-slate-600">{stop.networkName} • {stop.connectorType}</div>
                
                <div className="mt-2 pt-2 border-t border-slate-200 grid grid-cols-2 gap-1 text-[11px]">
                  <div>
                    <span className="text-slate-500">Arrival SOC:</span>{' '}
                    <strong className="text-rose-600">{stop.arrivalSocPercent}%</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Target SOC:</span>{' '}
                    <strong className="text-emerald-600">{stop.targetSocPercent}%</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Duration:</span>{' '}
                    <strong className="text-slate-800">~{stop.estimatedChargeMinutes} min</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Est. Cost:</span>{' '}
                    <strong className="text-slate-800">₹{stop.estimatedCost}</strong>
                  </div>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Floating Map Legend */}
      <div className="absolute bottom-4 left-4 z-[1000] bg-slate-950/80 backdrop-blur-md border border-slate-800 px-3 py-2 rounded-xl text-[11px] text-slate-300 space-y-1 shadow-lg pointer-events-none">
        <div className="font-semibold text-slate-200 text-[10px] uppercase tracking-wider">Route Indicator</div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span> Start Waypoint
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 ml-2"></span> Destination
        </div>
        {chargingStops.length > 0 && (
          <div className="flex items-center gap-2 text-amber-400">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span> Recommended Fast Charger
          </div>
        )}
      </div>
    </div>
  );
}
