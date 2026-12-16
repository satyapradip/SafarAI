'use client';
import {DiscoveryMarkers} from './DiscoveryMarkers';

import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { RouteBasemap, StreetMapFrame, useStreetMap } from './RouteBasemap';
import {
  CHARGING_UI_COPY,
  CONNECTOR_EVIDENCE_LABELS,
  availabilityDisplay,
  candidateReasonLabels,
  candidateRoutePositionApproximate,
  distanceFromRouteDisplay,
  type ChargingCandidate,
  type ChargingStopRecommendation,
} from '@safarai/types';
import { MapPin, Flag, MousePointerClick } from 'lucide-react';

/** A country-wide overview of India, shown only while no origin is known. It is a view, not a location. */
const INDIA_OVERVIEW_CENTER: [number, number] = [22.5, 79];
const INDIA_OVERVIEW_ZOOM = 5;

export interface ItineraryMapStop {
  id?: string;
  latitude: number;
  longitude: number;
  title: string;
  type: string;
  isSwapped?: boolean;
  timeSlot?: string;
  locationName?: string;
}

interface LeafletRouteMapProps {
  origin?: { latitude: number; longitude: number; name?: string };
  destination?: { latitude: number; longitude: number; name?: string };
  routeCoordinates?: [number, number][]; // [longitude, latitude]
  chargingStops?: ChargingStopRecommendation[];
  /** Canonical candidates (DEC-052): reachable stations that are NOT confirmed stops. */
  discovery?: import('@safarai/types').DiscoveryItem[];
  chargingCandidates?: ChargingCandidate[];
  arrivalSocPercent?: number;
  onSelectPoint?: (type: 'origin' | 'destination', coords: { latitude: number; longitude: number; name: string }) => void;
  itineraryStops?: ItineraryMapStop[];
  activeItineraryItem?: { latitude: number; longitude: number; title?: string } | null;
  followVehicle?: boolean;
}

// Map Click Listener component
function MapClickHandler({
  onMapClick,
}: {
  onMapClick?: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (onMapClick) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

// Auto fit map bounds hook + Container size invalidation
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
    // Invalidate map size on initial render and whenever coordinates change
    const timer1 = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const timer2 = setTimeout(() => {
      map.invalidateSize();
    }, 400);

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

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [map, coordinates, origin, destination]);

  return null;
}

// Map smooth focus / vehicle tracking handler
function ItineraryFocusHandler({
  activeItem,
  autoCenter = true,
}: {
  activeItem?: { latitude: number; longitude: number } | null;
  autoCenter?: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    if (!autoCenter) return;
    if (activeItem && activeItem.latitude && activeItem.longitude) {
      map.panTo([activeItem.latitude, activeItem.longitude], {
        animate: true,
        duration: 0.8,
        easeLinearity: 0.25,
      });
    }
  }, [map, activeItem, autoCenter]);
  return null;
}

// Custom DivIcons for crisp styling
const createOriginIcon = () =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #10b981; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 15px rgba(16,185,129,0.7); border: 2.5px solid #ffffff;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });

const createDestinationIcon = () =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #0ea5e9; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 15px rgba(14,165,233,0.7); border: 2.5px solid #ffffff;">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });

const createChargerIcon = (powerKw: number) =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: #f59e0b; color: #0f172a; width: 38px; height: 38px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; box-shadow: 0 0 20px rgba(245,158,11,0.8); border: 2.5px solid #ffffff; font-weight: 900; font-size: 9px; line-height: 1;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      <span>${powerKw}k</span>
    </div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -19],
  });

// Unconfirmed candidate: smaller, dashed neutral outline and "?" only. No bolt, power or fill, so it
// never reads as a recommended stop or implies availability, compatibility, power, time or cost.
const createCandidateIcon = () =>
  L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: rgba(255,255,255,0.92); color: #475569; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 2px dashed #64748b; font-weight: 800; font-size: 13px; line-height: 1;">?</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });

const createItineraryIcon = (type: string, isSwapped?: boolean) => {
  let bg = '#3b82f6';
  if (isSwapped) {
    bg = '#f43f5e';
  } else if (type === 'FOOD_STOP') {
    bg = '#f97316';
  } else if (type === 'CHARGING_STOP') {
    bg = '#eab308';
  } else if (type === 'HOTEL_CHECKIN') {
    bg = '#6366f1';
  } else if (type === 'ATTRACTION') {
    bg = '#a855f7';
  }

  return L.divIcon({
    className: 'custom-map-icon',
    html: `<div style="background-color: ${bg}; color: white; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 12px ${bg}; border: 2.5px solid #ffffff; font-weight: bold; font-size: 11px;">
      ★
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
};

export default function LeafletRouteMap({
  origin,
  destination,
  routeCoordinates,
  chargingStops = [],
  discovery=[],
  chargingCandidates = [],
  arrivalSocPercent,
  onSelectPoint,
  itineraryStops = [],
  activeItineraryItem,
  followVehicle = true,
}: LeafletRouteMapProps) {
  const basemap = useStreetMap();
  // Pin placement interaction mode: 'origin' | 'destination' | null
  const [pinMode, setPinMode] = useState<'origin' | 'destination' | null>(null);

  // Stable unique container ID per mount to guarantee clean Leaflet initialization
  const [mapContainerId] = useState(
    () => `safarai-route-map-${Math.random().toString(36).substring(2, 9)}`
  );

  // Clean up any residual Leaflet instance references on unmount to prevent 'Map container is already initialized'
  useEffect(() => {
    return () => {
      const container = document.getElementById(mapContainerId);
      if (container) {
        (container as unknown as { _leaflet_id: number | null })._leaflet_id = null;
      }
    };
  }, [mapContainerId]);

  const handleMapClick = (lat: number, lng: number) => {
    if (!onSelectPoint) return;

    // Default to pinMode if set, otherwise toggle intelligently
    const targetType: 'origin' | 'destination' =
      pinMode || (origin && !destination ? 'destination' : 'origin');

    const formattedName =
      targetType === 'origin'
        ? `Custom Start (${lat.toFixed(4)}, ${lng.toFixed(4)})`
        : `Custom End (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    onSelectPoint(targetType, {
      latitude: Math.round(lat * 10000) / 10000,
      longitude: Math.round(lng * 10000) / 10000,
      name: formattedName,
    });

    // If we just placed origin and destination is empty, switch to destination mode
    if (targetType === 'origin' && !destination) {
      setPinMode('destination');
    } else {
      setPinMode(null);
    }
  };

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

  // Without an origin the map opens on a country-wide overview of India, not on any city: no location is
  // implied until the traveler chooses one.
  const defaultCenter: [number, number] = origin
    ? [origin.latitude, origin.longitude]
    : INDIA_OVERVIEW_CENTER;
  const defaultZoom = origin ? 11 : INDIA_OVERVIEW_ZOOM;

  const canvas = (
    <div data-avoid-floating="" className={`isolate w-full h-full min-h-[460px] relative rounded-3xl overflow-hidden border border-slate-700/80 shadow-2xl bg-slate-950 ${pinMode ? 'cursor-crosshair' : ''}`}>
      {/* Floating Interactive Pin Placement Toolbar */}
      {onSelectPoint && (
        <div className="absolute top-4 left-4 z-[1000] flex flex-wrap items-center gap-2 bg-slate-950/85 backdrop-blur-xl border border-slate-700/80 p-1.5 rounded-2xl shadow-2xl">
          <button
            type="button"
            onClick={() => setPinMode(pinMode === 'origin' ? null : 'origin')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              pinMode === 'origin'
                ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.8)] ring-2 ring-white'
                : 'text-slate-300 hover:text-white hover:bg-obsidian-panel/80'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            <span>{pinMode === 'origin' ? 'Click Map for Start...' : 'Pick Start on Map'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPinMode(pinMode === 'destination' ? null : 'destination')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              pinMode === 'destination'
                ? 'bg-sky-500 text-slate-950 shadow-[0_0_15px_rgba(14,165,233,0.8)] ring-2 ring-white'
                : 'text-slate-300 hover:text-white hover:bg-obsidian-panel/80'
            }`}
          >
            <Flag className="w-3.5 h-3.5 text-sky-400" />
            <span>{pinMode === 'destination' ? 'Click Map for Destination...' : 'Pick Destination on Map'}</span>
          </button>

          {pinMode && (
            <span className="text-xs font-semibold text-amber-300 animate-pulse px-2 hidden sm:inline-flex items-center gap-1">
              <MousePointerClick className="w-3 h-3" />
              Click any point on map
            </span>
          )}
        </div>
      )}

      <MapContainer
        id={mapContainerId}
        key={mapContainerId}
        center={defaultCenter}
        zoom={defaultZoom}
        fadeAnimation={false}
        scrollWheelZoom={true}
        className="w-full h-full"
        style={{ minHeight: '460px', width: '100%', height: '100%' }}
      >
        <MapClickHandler onMapClick={handleMapClick} />

        <RouteBasemap key={basemap.attempt} onState={basemap.setState} />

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
            <Popup className="antigravity-popup">
              <div className="p-2 text-slate-900">
                <div className="font-bold text-xs text-emerald-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> Start Location
                </div>
                <div className="text-xs font-semibold text-slate-800 mt-1">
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
            <Popup className="antigravity-popup">
              <div className="p-2 text-slate-900">
                <div className="font-bold text-xs text-azure-600 flex items-center gap-1">
                  <Flag className="w-3.5 h-3.5" /> Destination
                </div>
                <div className="text-xs font-semibold text-slate-800 mt-1">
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
                weight: 9,
                opacity: 0.35,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
            {/* Main Crisp Polyline */}
            <Polyline
              positions={polylinePositions}
              pathOptions={{
                color: polylineColor,
                weight: 4.5,
                opacity: 1,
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
            <Popup className="antigravity-popup">
              <div className="p-2 text-slate-900 min-w-[210px]">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase font-black tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                    Charging Stop
                  </span>
                  <span className="text-xs font-black text-slate-800">{stop.chargerPowerKw} kW</span>
                </div>
                <div className="font-black text-xs text-slate-900 mt-1.5">{stop.stationName}</div>
                <div className="text-xs font-medium text-slate-600">{stop.networkName} • {stop.connectorType}</div>
                
                <div className="mt-2 pt-2 border-t border-slate-200 grid grid-cols-2 gap-1.5 text-xs">
                  <div>
                    <span className="text-slate-500">Arrival SOC:</span>{' '}
                    <strong className="text-rose-600 font-bold">{stop.arrivalSocPercent}%</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Target SOC:</span>{' '}
                    <strong className="text-emerald-600 font-bold">{stop.targetSocPercent}%</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Charging (est.):</span>{' '}
                    <strong className="text-slate-900 font-bold">~{stop.estimatedChargeMinutes} min</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Est. Cost:</span>{' '}
                    {/* The legacy view carries no currency, so none is assumed. */}
                    <strong className="text-slate-900 font-bold">
                      {stop.estimatedCost === null ? 'Cost unknown' : `${stop.estimatedCost} (currency not reported)`}
                    </strong>
                  </div>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        <DiscoveryMarkers items={discovery}/>
        {/* Unconfirmed charging candidates: never confirmed stops */}
        {chargingCandidates.map((candidate) => {
          const availability = availabilityDisplay(candidate.availability);
          return (
            <Marker
              key={`candidate-${candidate.stationId}`}
              position={[candidate.location.latitude, candidate.location.longitude]}
              icon={createCandidateIcon()}
            >
              <Popup className="antigravity-popup">
                <div className="p-2 text-slate-900 min-w-[220px] max-w-[260px]">
                  <span className="text-xs uppercase font-black tracking-wider text-slate-700 bg-slate-100 border border-dashed border-slate-400 px-2 py-0.5 rounded-full">
                    {CHARGING_UI_COPY.candidateHeading}
                  </span>
                  <div className="font-black text-xs text-slate-900 mt-1.5">{candidate.stationName}</div>
                  <div className="text-xs font-medium text-slate-600">{candidate.networkName}</div>
                  <ul className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-700 list-disc pl-4 space-y-0.5">
                    {candidateReasonLabels(candidate).map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  <div className="mt-1.5 text-xs text-slate-600">
                    Connectors: {CONNECTOR_EVIDENCE_LABELS[candidate.connectorEvidence]}
                  </div>
                  <div className="text-xs text-slate-600">
                    {availability.known
                      ? `Availability: ${availability.text}${availability.counts ? ` (${availability.counts})` : ''}`
                      : availability.text}
                  </div>
                  <div className="text-xs text-slate-600">
                    {distanceFromRouteDisplay(candidate.distanceFromRouteMeters)}
                    {candidateRoutePositionApproximate(candidate) && '; position along the route is approximate'}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Animated Vehicle / Active Waypoint Marker with Pulsing Radar Ring */}
        {activeItineraryItem && (
          <Marker
            position={[activeItineraryItem.latitude, activeItineraryItem.longitude]}
            icon={L.divIcon({
              className: 'custom-car-marker',
              html: `<div style="position: relative; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center;">
                <div style="position: absolute; inset: 0; border-radius: 50%; background-color: rgba(6, 182, 212, 0.4); animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
                <div style="width: 32px; height: 32px; border-radius: 50%; background-color: #06b6d4; color: #ffffff; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 20px rgba(6, 182, 212, 0.9); border: 2.5px solid #ffffff;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
                    <circle cx="7" cy="17" r="2"/>
                    <path d="M9 17h6"/>
                    <circle cx="17" cy="17" r="2"/>
                  </svg>
                </div>
              </div>`,
              iconSize: [42, 42],
              iconAnchor: [21, 21],
              popupAnchor: [0, -21],
            })}
          >
            {activeItineraryItem.title && (
              <Popup className="antigravity-popup">
                <div className="p-1 text-xs font-bold text-slate-900">
                  {activeItineraryItem.title}
                </div>
              </Popup>
            )}
          </Marker>
        )}

        {/* Map smooth focus / vehicle tracking on active coordinate */}
        <ItineraryFocusHandler activeItem={activeItineraryItem} autoCenter={followVehicle} />

        {/* Itinerary Waypoints Along the Corridor */}
        {itineraryStops.map((item, idx) => (
          <Marker
            key={item.id || `itin-stop-${idx}`}
            position={[item.latitude, item.longitude]}
            icon={createItineraryIcon(item.type, item.isSwapped)}
          >
            <Popup className="antigravity-popup">
              <div className="p-2 text-slate-900 min-w-[200px]">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className={`text-xs uppercase font-bold px-2 py-0.5 rounded-full ${item.isSwapped ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-800'}`}>
                    {item.isSwapped ? 'Weather-Swap' : item.type.replace('_', ' ')}
                  </span>
                  {item.timeSlot && <span className="text-xs text-slate-500">{item.timeSlot}</span>}
                </div>
                <div className="font-bold text-xs text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-600 mt-0.5">{item.locationName}</div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Floating Map Legend HUD with Antigravity Glassmorphism */}
      <div className="absolute bottom-4 left-4 z-[1000] bg-slate-950/85 backdrop-blur-xl border border-slate-700/80 px-3.5 py-2.5 rounded-2xl text-xs text-slate-200 space-y-1.5 shadow-2xl pointer-events-none">
        <div className="font-black text-slate-100 text-xs uppercase tracking-wider">Route Indicator</div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span> Start Waypoint
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400 ml-2 shadow-[0_0_8px_rgba(56,189,248,0.8)]"></span> Destination
        </div>
        {chargingStops.length > 0 && (
          <div className="flex items-center gap-2 text-amber-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"></span> Recommended charging stop
          </div>
        )}
        {chargingCandidates.length > 0 && (
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-300"></span> Unconfirmed candidate (not a stop)
          </div>
        )}
      </div>
    </div>
  );

  return (
    <StreetMapFrame state={basemap.state} retry={basemap.retry}
      details={polylinePositions.length > 1 ? 'Your calculated route and trip details are still available.' : undefined}>
      {canvas}
    </StreetMapFrame>
  );
}
