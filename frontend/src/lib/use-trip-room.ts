'use client';

import { useEffect, useRef, useState } from 'react';
import {
  TRIP_LOCATION_EVENT,
  TRIP_STATE_EVENT,
  tripLocationEventSchema,
  tripStateEventSchema,
  type TripLocationEvent,
  type TripStateEvent,
} from '@safarai/types';
import { useSocket } from '@/providers/SocketProvider';
import type { RoomJoinResult } from './realtime';

export type TripRoomStatus = 'idle' | 'joining' | 'joined' | 'refused' | 'unavailable';

export function roomStatusFor(result: RoomJoinResult): TripRoomStatus {
  if (result.ok) return 'joined';
  return result.code === 'UNAUTHORIZED' || result.code === 'NOT_FOUND' || result.code === 'FORBIDDEN' ? 'refused' : 'unavailable';
}

interface TripRoomHandlers {
  onState: (event: TripStateEvent) => void;
  onLocation: (event: TripLocationEvent) => void;
  /** After every successful (re)join: reload the authoritative REST state. */
  onJoined: () => void;
}

/**
 * Joins the owner-only `trip:<id>` room while `enabled`, listens for `trip:state` / `trip:location` for this
 * trip only (schema-checked; anything malformed is dropped), and calls `onJoined` after each (re)join so the
 * page reconciles with REST. Duplicate / out-of-order events are dropped by the page (isNewerTrip*).
 */
export function useTripRoom(tripId: string | null, enabled: boolean, handlers: TripRoomHandlers): TripRoomStatus {
  const { socket, connectionState, connectionEpoch, joinTripRoom, leaveTripRoom, hasRoom, onRoomStatus } = useSocket();
  const [status, setStatus] = useState<TripRoomStatus>('idle');
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Rejoin outcomes reported by the provider after a reconnect.
  useEffect(() => {
    if (!tripId || !enabled) return;
    return onRoomStatus(tripId, (result) => {
      setStatus(roomStatusFor(result));
      if (result.ok) handlersRef.current.onJoined();
    });
  }, [tripId, enabled, onRoomStatus]);

  // Join on first connect, and on later connects when the provider is not already rejoining it.
  useEffect(() => {
    if (!tripId || !enabled) {
      setStatus('idle');
      return;
    }
    if (connectionState !== 'connected') {
      setStatus((s) => (s === 'refused' ? s : 'unavailable'));
      return;
    }
    if (hasRoom(tripId)) return; // the provider's rejoin reports through onRoomStatus
    let cancelled = false;
    setStatus('joining');
    void joinTripRoom(tripId).then((result) => {
      if (cancelled) return;
      setStatus(roomStatusFor(result));
      if (result.ok) handlersRef.current.onJoined();
    });
    return () => {
      cancelled = true;
    };
  }, [tripId, enabled, connectionState, connectionEpoch, joinTripRoom, hasRoom]);

  // Leave when the trip no longer needs live updates or the page unmounts.
  useEffect(() => {
    if (!tripId || !enabled) return;
    return () => leaveTripRoom(tripId);
  }, [tripId, enabled, leaveTripRoom]);

  useEffect(() => {
    if (!socket || !tripId || !enabled) return;
    const onState = (raw: unknown) => {
      const parsed = tripStateEventSchema.safeParse(raw);
      if (parsed.success && parsed.data.tripId === tripId) handlersRef.current.onState(parsed.data);
    };
    const onLocation = (raw: unknown) => {
      const parsed = tripLocationEventSchema.safeParse(raw);
      if (parsed.success && parsed.data.tripId === tripId) handlersRef.current.onLocation(parsed.data);
    };
    socket.on(TRIP_STATE_EVENT, onState);
    socket.on(TRIP_LOCATION_EVENT, onLocation);
    return () => {
      socket.off(TRIP_STATE_EVENT, onState);
      socket.off(TRIP_LOCATION_EVENT, onLocation);
    };
  }, [socket, tripId, enabled]);

  return status;
}
