'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChargingStationDto } from '@safarai/types';
import Link from 'next/link';
import { Sun, Moon, Globe } from 'lucide-react';
import {
  getOlaMapsTileUrl,
  getFallbackTileUrl,
  OLA_MAPS_ATTRIBUTION,
  OlaMapStyle,
} from '@/lib/olamaps';

interface StationLocatorMapProps {
  stations: ChargingStationDto[];
  selectedStationId?: string | null;
  onSelectStation?: (station: ChargingStationDto) => void;
  center?: [number, number];
  zoom?: number;
}

// Controller to smoothly pan to selected station or search center
function MapRecenter({
  center,
  zoom,
  selectedStation,
}: {
  center: [number, number];
  zoom: number;
  selectedStation?: ChargingStationDto;
}) {
  const map = useMap();

  useEffect(() => {
    // Invalidate map size on mount to eliminate gray tile rendering bugs
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    if (selectedStation) {
      map.flyTo([selectedStation.latitude, selectedStation.longitude], 14, {
        duration: 1.2,
      });
    } else {
      map.setView(center, zoom);
    }

    return () => clearTimeout(timer);
  }, [center, zoom, selectedStation, map]);

  return null;
}

// Custom DivIcons for crisp styling
function createStationMarkerIcon(st: ChargingStationDto, isSelected: boolean) {
  const isAvailable = st.availableSlots > 0;
  const color = isSelected
    ? '#2563eb' // Azure Blue selected
    : isAvailable
    ? '#10b981' // Green available
    : '#f43f5e'; // Crimson full

  return L.divIcon({
    className: 'custom-station-marker',
    html: `
      <div style="
        background-color: ${color};
        color: white;
        width: ${isSelected ? '46px' : '36px'};
        height: ${isSelected ? '46px' : '36px'};
        border-radius: 50%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 ${isSelected ? '25px rgba(37,99,235,0.9)' : '12px rgba(0,0,0,0.3)'};
        border: ${isSelected ? '3.5px solid #ffffff' : '2px solid #ffffff'};
        transition: all 0.2s ease-out;
        font-family: inherit;
      ">
        <svg width="${isSelected ? '18' : '14'}" height="${isSelected ? '18' : '14'}" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
        </svg>
        <span style="font-size: ${isSelected ? '10px' : '8px'}; font-weight: 900; line-height: 1; margin-top: 1px;">
          ${st.availableSlots}/${st.totalSlots}
        </span>
      </div>
    `,
    iconSize: [isSelected ? 46 : 36, isSelected ? 46 : 36],
    iconAnchor: [isSelected ? 23 : 18, isSelected ? 23 : 18],
  });
}

export function StationLocatorMap({
  stations,
  selectedStationId,
  onSelectStation,
  center = [19.076, 72.8777], // Mumbai default
  zoom = 11,
}: StationLocatorMapProps) {
  // Stable unique container ID per mount to guarantee clean Leaflet initialization
  const [mapContainerId] = useState(
    () => `safarai-station-map-${Math.random().toString(36).substring(2, 9)}`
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

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId),
    [stations, selectedStationId]
  );

  const [mapStyle, setMapStyle] = useState<OlaMapStyle>('light');
  const [tileErrorOccurred, setTileErrorOccurred] = useState(false);

  const activeTileUrl = tileErrorOccurred ? getFallbackTileUrl(mapStyle) : getOlaMapsTileUrl(mapStyle);

  return (
    <div className="w-full h-full min-h-[460px] rounded-3xl overflow-hidden shadow-soft-float border border-slate-200/90 relative bg-slate-100">
      {/* Ola Maps Layer Style Switcher */}
      <div className="absolute top-4 right-4 z-[400] flex items-center gap-1 p-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-neo-sm">
        <button
          type="button"
          onClick={() => { setMapStyle('light'); setTileErrorOccurred(false); }}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all ${
            mapStyle === 'light' ? 'bg-azure-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Ola Maps Standard Light"
        >
          <Sun className="w-3 h-3 text-amber-500" />
          <span>Ola Light</span>
        </button>
        <button
          type="button"
          onClick={() => { setMapStyle('dark'); setTileErrorOccurred(false); }}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all ${
            mapStyle === 'dark' ? 'bg-slate-900 text-cyan-300 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Ola Maps Dark Night HUD"
        >
          <Moon className="w-3 h-3 text-cyan-500" />
          <span>Ola Dark</span>
        </button>
        <button
          type="button"
          onClick={() => { setMapStyle('satellite'); setTileErrorOccurred(false); }}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all ${
            mapStyle === 'satellite' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Ola Maps Satellite"
        >
          <Globe className="w-3 h-3 text-emerald-500" />
          <span>Satellite</span>
        </button>
      </div>

      <MapContainer
        id={mapContainerId}
        key={mapContainerId}
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        className="w-full h-full z-10"
        style={{ minHeight: '460px', width: '100%', height: '100%' }}
      >
        <TileLayer
          key={`${mapStyle}-${tileErrorOccurred ? 'fallback' : 'ola'}`}
          attribution={OLA_MAPS_ATTRIBUTION}
          url={activeTileUrl}
          maxZoom={19}
          eventHandlers={{
            tileerror: () => {
              if (!tileErrorOccurred) setTileErrorOccurred(true);
            },
          }}
        />

        <MapRecenter center={center} zoom={zoom} selectedStation={selectedStation} />

        {stations.map((st) => {
          const isSelected = st.id === selectedStationId;
          const icon = createStationMarkerIcon(st, isSelected);

          return (
            <Marker
              key={st.id}
              position={[st.latitude, st.longitude]}
              icon={icon}
              eventHandlers={{
                click: () => onSelectStation?.(st),
              }}
            >
              <Popup className="custom-station-popup">
                <div className="p-1 max-w-[240px]">
                  <div className="text-[10px] font-black text-azure-600 uppercase tracking-wider">
                    {st.networkName}
                  </div>
                  <h4 className="text-sm font-black text-slate-900 mt-0.5 leading-snug">
                    {st.name}
                  </h4>
                  <p className="text-[11px] font-medium text-slate-600 mt-1 line-clamp-2">
                    {st.address}
                  </p>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 text-xs">
                    <span className="font-black text-slate-900">⚡ {st.maxPowerKw} kW</span>
                    <span className="font-bold text-emerald-600">
                      {st.availableSlots} / {st.totalSlots} Free
                    </span>
                  </div>

                  <div className="mt-3">
                    <Link
                      href={`/stations/${st.id}/book`}
                      className="block w-full py-2.5 rounded-xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-black text-center text-xs shadow-md shadow-azure-600/20 active:scale-95 transition-all"
                    >
                      Lock 30-Min Slot →
                    </Link>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
