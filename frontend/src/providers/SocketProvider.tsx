'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL, getAccessToken, refreshSession, subscribeAccessToken } from '@/lib/api-client';
import { parseJoinAck, realtimeUrl, type ConnectionState, type RoomJoinResult } from '@/lib/realtime';
import { RealtimeSession } from '@/lib/realtime-session';

/**
 * One Socket.IO connection for the app (Phase 8, DEC-068). The decisions (token changes, sign-out, refused
 * handshakes, room rejoin, proactive refresh) live in `RealtimeSession` (lib/realtime-session.ts, unit-tested);
 * this component only wires a Socket.IO client and React state to it.
 *
 * The access token travels only in the handshake `auth` payload, read at every (re)connect: never a URL, query
 * string or log. Without a token the socket is anonymous: public station rooms only.
 */

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  connectionState: ConnectionState;
  /** Increments on every successful (re)connect. */
  connectionEpoch: number;
  joinTripRoom: (tripId: string) => Promise<RoomJoinResult>;
  leaveTripRoom: (tripId: string) => void;
  /** Whether the server granted `tripId` for the current identity (the provider rejoins it after a reconnect). */
  hasRoom: (tripId: string) => boolean;
  /** Rejoin outcomes for `tripId` after reconnects. Returns the unsubscribe function. */
  onRoomStatus: (tripId: string, listener: (result: RoomJoinResult) => void) => () => void;
}

const notConnected = async (): Promise<RoomJoinResult> => ({ ok: false, code: 'NOT_CONNECTED' });

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
  connectionState: 'disconnected',
  connectionEpoch: 0,
  joinTripRoom: notConnected,
  leaveTripRoom: () => undefined,
  hasRoom: () => false,
  onRoomStatus: () => () => undefined,
});

const JOIN_TIMEOUT_MS = 5000;

function emitJoin(socket: Socket, tripId: string): Promise<RoomJoinResult> {
  if (!socket.connected) return notConnected();
  return new Promise((resolve) => {
    socket.timeout(JOIN_TIMEOUT_MS).emit('trip:join', tripId, (err: unknown, ack: unknown) => {
      resolve(err ? { ok: false, code: 'TIMEOUT' } : parseJoinAck(ack));
    });
  });
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const sessionRef = useRef<RealtimeSession | null>(null);
  const roomListeners = useRef<Map<string, Set<(result: RoomJoinResult) => void>>>(new Map());

  useEffect(() => {
    const instance = io(realtimeUrl(process.env.NEXT_PUBLIC_WS_URL, API_BASE_URL), {
      withCredentials: true,
      autoConnect: false,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
      transports: ['websocket', 'polling'],
      // Read at every (re)connect, so a refreshed token is always the one presented.
      auth: (cb) => {
        const current = getAccessToken();
        cb(current ? { token: current } : {});
      },
    });

    const session = new RealtimeSession(
      {
        get connected() {
          return instance.connected;
        },
        get active() {
          return instance.active;
        },
        connect: () => void instance.connect(),
        disconnect: () => void instance.disconnect(),
        join: (tripId) => emitJoin(instance, tripId),
        leave: (tripId) => void instance.emit('trip:leave', tripId),
      },
      { getToken: getAccessToken, refresh: refreshSession },
      {
        state: setConnectionState,
        connected: setConnectionEpoch,
        roomResult: (tripId, result) => roomListeners.current.get(tripId)?.forEach((listener) => listener(result)),
        roomsChanged: () => undefined,
      },
      {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
        now: () => Date.now(),
      }
    );
    sessionRef.current = session;

    instance.on('connect', () => void session.handleConnect());
    instance.on('disconnect', (reason) => session.handleDisconnect(reason));
    instance.on('connect_error', (err: Error) => session.handleConnectError(err.message));
    instance.io.on('reconnect_failed', () => setConnectionState('disconnected'));
    const unsubscribe = subscribeAccessToken((next) => session.tokenChanged(next));

    setSocket(instance);
    instance.connect();

    return () => {
      unsubscribe();
      session.dispose();
      sessionRef.current = null;
      instance.removeAllListeners();
      instance.disconnect();
    };
  }, []);

  const joinTripRoom = useCallback(async (tripId: string) => sessionRef.current?.join(tripId) ?? notConnected(), []);
  const leaveTripRoom = useCallback((tripId: string) => sessionRef.current?.leave(tripId), []);
  const hasRoom = useCallback((tripId: string) => sessionRef.current?.hasRoom(tripId) ?? false, []);

  const onRoomStatus = useCallback((tripId: string, listener: (result: RoomJoinResult) => void) => {
    const listeners = roomListeners.current.get(tripId) ?? new Set();
    listeners.add(listener);
    roomListeners.current.set(tripId, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) roomListeners.current.delete(tripId);
    };
  }, []);

  const value = useMemo<SocketContextType>(
    () => ({
      socket,
      isConnected: connectionState === 'connected',
      connectionState,
      connectionEpoch,
      joinTripRoom,
      leaveTripRoom,
      hasRoom,
      onRoomStatus,
    }),
    [socket, connectionState, connectionEpoch, joinTripRoom, leaveTripRoom, hasRoom, onRoomStatus]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
