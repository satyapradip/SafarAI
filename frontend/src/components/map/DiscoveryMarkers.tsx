'use client';
import { CircleMarker, Popup } from 'react-leaflet';
import type { DiscoveryItem } from '@safarai/types';

export function DiscoveryMarkers({ items }: { items: DiscoveryItem[] }) {
  return (
    <>
      {items.map((item) => (
        <CircleMarker
          key={[item.name, item.latitude, item.longitude].join('/')}
          center={[item.latitude, item.longitude]}
          radius={8}
          pathOptions={{ color: '#182d48', weight: 2, fillColor: '#ffcb66', fillOpacity: 1 }}
        >
          <Popup>
            <strong>{item.name}</strong>
            <br />
            Possible stop · {item.source}
            <br />
            Confirm access before travelling.
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}
