'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { Notice } from '@/components/ui/notice';
import { Button } from '@/components/ui/button';

type TileState = 'loading' | 'ready' | 'unavailable';

export function useStreetMap() {
  const [state, setState] = useState<TileState>('loading');
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setState('loading');
    setAttempt(value => value + 1);
  };
  return { state, setState, attempt, retry };
}

export function StreetMapFrame({ state, retry, details, children }: {
  state: TileState;
  retry: () => void;
  details?: ReactNode;
  children: ReactNode;
}) {
  const hidden = state !== 'ready';
  return (
    <div className={hidden ? 'relative overflow-hidden' : 'relative'} data-avoid-floating="">
      {/* Keep Leaflet measurable while tiles load, without displaying ungrounded overlays. */}
      <div inert={hidden} aria-hidden={hidden} className={hidden ? 'invisible absolute inset-x-0 top-0' : undefined}>
        {children}
      </div>
      {state === 'loading' && <Notice title="Loading street map…" />}
      {state === 'unavailable' && (
        <Notice tone="warning" title="Street map unavailable." data-testid="basemap-outage"
          actions={<Button type="button" variant="secondary" onClick={retry}>Retry street map</Button>}>
          {details}
        </Notice>
      )}
    </div>
  );
}

/** Only report a settled outage of tiles that intersect the current viewport. */
export function RouteBasemap({ onState }: { onState: (state: TileState) => void }) {
  const map = useMap();
  useEffect(() => {
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    });
    const tiles = new Map<HTMLElement, { coords: L.Coords; state: TileState }>();
    let frame = 0;
    let previous: TileState = 'loading';
    const evaluate = () => {
      frame = 0;
      const bounds = map.getPixelBounds();
      const size = layer.getTileSize();
      let visible = 0;
      let failures = 0;
      let loaded = 0;
      for (const { coords, state } of tiles.values()) {
        if (coords.z !== map.getZoom()) continue;
        const corner = coords.scaleBy(size);
        if (!bounds.overlaps(L.bounds(corner, corner.add(size)))) continue;
        visible++;
        if (state === 'unavailable') failures++;
        if (state === 'ready') loaded++;
      }
      const next = loaded ? 'ready' : visible > 0 && failures === visible ? 'unavailable' : 'loading';
      if (next !== previous) {
        previous = next;
        onState(next);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(evaluate); };
    layer.on('tileloadstart', (event: L.TileEvent) => {
      tiles.set(event.tile, { coords: event.coords, state: 'loading' });
      schedule();
    });
    layer.on('tileload', (event: L.TileEvent) => {
      const tile = tiles.get(event.tile);
      if (tile) tile.state = 'ready';
      schedule();
    });
    layer.on('tileerror', (event: L.TileErrorEvent) => {
      const tile = tiles.get(event.tile);
      if (tile) tile.state = 'unavailable';
      schedule();
    });
    layer.on('tileunload', (event: L.TileEvent) => {
      tiles.delete(event.tile);
      schedule();
    });
    map.on('moveend zoomend resize', schedule);
    layer.addTo(map);
    return () => {
      map.off('moveend zoomend resize', schedule);
      layer.remove();
      layer.off();
      cancelAnimationFrame(frame);
    };
  }, [map, onState]);
  return null;
}
