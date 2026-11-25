import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import {
  TelemetryUpdateDto,
  LowBatteryAlertDto,
  TRIP_LOCATION_EVENT,
  TRIP_STATE_EVENT,
  type TripLocationEvent,
  type TripStateEvent,
} from '@safarai/types';
import { authenticateSocket, handleClientTelemetry, handleJoin, handleLeave, revalidateMembership } from './socket-auth.js';

export class SocketService {
  private io: SocketIOServer | null = null;

  public init(httpServer: HttpServer): SocketIOServer {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: config.CORS_ORIGIN,
        credentials: true,
      },
      pingTimeout: 30000,
      pingInterval: 10000,
    });

    // R1-C: verify the handshake token (if any) before any event is handled.
    this.io.use((socket, next) => authenticateSocket(socket, next));

    this.io.on('connection', (socket: Socket) => {
      logger.info({ socketId: socket.id, authenticated: Boolean(socket.data.user) }, 'Client connected to WebSocket server');

      // Every join is authorized on the server for the exact room; the room name is never proof of access.
      socket.on('join_room', async (roomName: unknown, ack?: unknown) => {
        const decision = await handleJoin(socket, roomName, ack);
        logger.debug({ socketId: socket.id, ok: decision.ok }, 'Socket room join decided');
      });

      socket.on('leave_room', (roomName: unknown) => handleLeave(socket, roomName));

      // Live trip room: the trip's owner only.
      socket.on('trip:join', async (tripId: unknown, ack?: unknown) => {
        const decision = await handleJoin(socket, typeof tripId === 'string' ? `trip:${tripId}` : null, ack);
        logger.debug({ socketId: socket.id, ok: decision.ok }, 'Socket live trip join decided');
      });

      socket.on('trip:leave', (tripId: unknown) => {
        if (typeof tripId === 'string') handleLeave(socket, `trip:${tripId}`);
      });

      // Client telemetry is never relayed: trip state is server-owned (R1-C).
      socket.on('telemetry:push', (_data: unknown, ack?: unknown) => handleClientTelemetry(ack));

      socket.on('disconnect', (reason) => {
        logger.info({ socketId: socket.id, reason }, 'Socket disconnected');
      });
    });

    return this.io;
  }

  public getIO(): SocketIOServer {
    if (!this.io) {
      throw new Error('Socket.io has not been initialized yet');
    }
    return this.io;
  }

  /**
   * Delivers a private event only to members of `room` that are still authorized for it, re-checked now
   * (R1-C): joining once is not a standing grant. A member that is definitively no longer authorized
   * (expired token, revoked session, expired intent session, resource gone) is evicted; when the check
   * (including the session-revocation lookup) cannot be completed, the member gets nothing this time.
   * Never rejects.
   */
  private async emitToAuthorizedMembers(room: string, event: string, payload: unknown): Promise<void> {
    if (!this.io) return;
    try {
      const members = await this.io.in(room).fetchSockets();
      await Promise.all(
        members.map(async (member) => {
          const verdict = await revalidateMembership(member.data, room);
          if (verdict === 'DELIVER') member.emit(event, payload);
          else if (verdict === 'EVICT') member.leave(room);
        })
      );
    } catch (err) {
      logger.error({ err, room, event }, 'Private realtime delivery failed; nothing was delivered');
    }
  }

  /**
   * Committed live-trip state (Phase 8, DEC-068) to the trip room only; every member is re-authorized as the
   * trip's owner at send time. Clients drop an event whose `stateVersion` is not newer than what they hold and
   * reconcile with `GET /trips/:id/live` after a reconnect (REST is authoritative).
   */
  public emitTripState(tripId: string, event: TripStateEvent): Promise<void> {
    return this.emitToAuthorizedMembers(`trip:${tripId}`, TRIP_STATE_EVENT, event);
  }

  /**
   * The last accepted location fix of a live trip, to the trip's owner only (never a global or public room).
   * The coordinates are not logged here or by the delivery path.
   */
  public emitTripLocation(tripId: string, event: TripLocationEvent): Promise<void> {
    return this.emitToAuthorizedMembers(`trip:${tripId}`, TRIP_LOCATION_EVENT, event);
  }

  /**
   * Broadcast telemetry update to the authorized members of a trip room.
   */
  public emitTripTelemetry(tripId: string, telemetry: TelemetryUpdateDto): Promise<void> {
    return this.emitToAuthorizedMembers(`trip:${tripId}`, 'telemetry:update', {
      ...telemetry,
      timestamp: telemetry.timestamp || new Date().toISOString(),
    });
  }

  /**
   * Broadcast low battery alert to the authorized members of a trip room.
   * Triggers when SOC < 15%, includes nearest charger recommendation.
   */
  public emitLowBatteryAlert(tripId: string, alertData: LowBatteryAlertDto): Promise<void> {
    logger.warn(
      { tripId, soc: alertData.currentSocPercent, alertLevel: alertData.alertLevel },
      'Low battery alert broadcast to trip room'
    );
    return this.emitToAuthorizedMembers(`trip:${tripId}`, 'trip:low_battery_alert', {
      ...alertData,
      timestamp: new Date().toISOString(),
    });
  }

  public emitStationOccupancyChanged(stationId: string, availableSlots: number | null, status: string): void {
    if (!this.io) return;
    this.io.to('stations').emit('station:occupancy_changed', {
      stationId,
      availableSlots,
      status,
      timestamp: new Date().toISOString(),
    });
    this.io.to(`station:${stationId}`).emit('station:occupancy_changed', {
      stationId,
      availableSlots,
      status,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Server-only `sos:support` room. No client can join it: there is no verified staff provisioning path or
   * support console (socket-auth.ts). It is an internal channel, not a dispatch provider, and confirms
   * nothing to the traveler.
   */
  public emitSosNewRequest(sosRequest: unknown): Promise<void> {
    return this.emitToAuthorizedMembers('sos:support', 'sos:new_request', {
      request: sosRequest,
      timestamp: new Date().toISOString(),
    });
  }

  public async emitSosStatusChanged(ticketId: string, status: string, assignedStaffName?: string | null): Promise<void> {
    const payload = { ticketId, status, assignedStaffName, timestamp: new Date().toISOString() };
    await this.emitToAuthorizedMembers('sos:support', 'sos:status_changed', payload);
    await this.emitToAuthorizedMembers(`sos:ticket:${ticketId}`, 'sos:status_changed', payload);
  }
}

export const socketService = new SocketService();
