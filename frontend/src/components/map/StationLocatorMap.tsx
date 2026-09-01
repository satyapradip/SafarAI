'use client';

import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChargingStationDto } from '@safarai/types';
import Link from 'next/link';

interface StationLocatorMapProps {
  stations: ChargingStationDto[];
  selectedStationId?: string | null;
  onSelectStation?: (station: ChargingStationDto) => void;
  center?: [number, number];
  zoom?: number;
}

// Helper to pan map when selected station changes + container size invalidation
function MapRecenter({
  center,
  zoom,
  selectedStation,
}: {
  center: [number, number];
  zoom: number;
  selectedStation?: ChargingStationDto | null;
}) {
  const map = useMap();

  useEffect(() => {
    const timer1 = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const timer2 = setTimeout(() => {
      map.invalidateSize();
    }, 400);

    if (selectedStation) {
      map.flyTo([selectedStation.latitude, selectedStation.longitude], 14, {
        duration: 1.2,
      });
    } else if (center) {
      map.setView(center, zoom);
    }

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [selectedStation, center, zoom, map]);

  return null;
}

// Custom Marker Generator with SVG Glow and Occupancy Badges
function createStationMarkerIcon(station: ChargingStationDto, isSelected: boolean) {
  let bgColor = '#10b981'; // Emerald (High availability)
  let ringColor = 'rgba(16, 185, 129, 0.4)';
  let label = `${station.availableSlots}`;

  if (station.status !== 'ACTIVE') {
    bgColor = '#94a3b8';
    ringColor = 'rgba(148, 163, 184, 0.3)';
    label = '✕';
  } else if (station.availableSlots === 0) {
    bgColor = '#ef4444';
    ringColor = 'rgba(239, 68, 68, 0.4)';
    label = '0';
  } else if (station.availableSlots < 3) {
    bgColor = '#f59e0b';
    ringColor = 'rgba(245, 158, 11, 0.4)';
  }

  const iconHtml = `
    <div style="
      position: relative;
      width: ${isSelected ? '46px' : '36px'};
      height: ${isSelected ? '46px' : '36px'};
      border-radius: 50%;
      background: ${bgColor};
      border: 3px solid #ffffff;
      box-shadow: 0 0 0 4px ${ringColor}, 0 10px 20px rgba(0,0,0,0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      font-weight: 900;
      font-size: ${isSelected ? '13px' : '11px'};
      cursor: pointer;
      transform: translate(-50%, -50%);
      transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    ">
      <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
        <span style="font-size: ${isSelected ? '12px' : '10px'}">⚡</span>
        <span>${label}</span>
      </div>
    </div>
  `;

  return L.divIcon({
    html: iconHtml,
    className: 'custom-station-pin',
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
  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId),
    [stations, selectedStationId]
  );

  return (
    <div className="w-full h-full min-h-[460px] rounded-3xl overflow-hidden shadow-soft-float border border-slate-200/90 relative bg-slate-100">
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        className="w-full h-full z-10"
        style={{ minHeight: '460px', width: '100%', height: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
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
