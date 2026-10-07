import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { TelemetryUpdateDto, LowBatteryAlertDto } from '@safarai/types';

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

    this.io.on('connection', (socket: Socket) => {
      logger.info({ socketId: socket.id }, 'Client connected to WebSocket server');

      socket.on('join_room', (roomName: string) => {
        socket.join(roomName);
        logger.debug({ socketId: socket.id, room: roomName }, 'Socket joined room');
      });

      socket.on('leave_room', (roomName: string) => {
        socket.leave(roomName);
        logger.debug({ socketId: socket.id, room: roomName }, 'Socket left room');
      });

      // Live trip telemetry: client pushes GPS + battery data, we broadcast to co-travelers
      socket.on('telemetry:push', (data: { tripId: string; telemetry: TelemetryUpdateDto }) => {
        if (data.tripId && data.telemetry) {
          socket.to(`trip:${data.tripId}`).emit('telemetry:update', {
            ...data.telemetry,
            timestamp: data.telemetry.timestamp || new Date().toISOString(),
          });
          logger.debug(
            { socketId: socket.id, tripId: data.tripId, soc: data.telemetry.currentSocPercent },
            'Telemetry update broadcast to trip room'
          );
        }
      });

      // Join a live trip room
      socket.on('trip:join', (tripId: string) => {
        socket.join(`trip:${tripId}`);
        logger.info({ socketId: socket.id, tripId }, 'Socket joined live trip room');
      });

      socket.on('trip:leave', (tripId: string) => {
        socket.leave(`trip:${tripId}`);
        logger.debug({ socketId: socket.id, tripId }, 'Socket left live trip room');
      });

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
   * Broadcast telemetry update to all co-travelers in a trip room.
   */
  public emitTripTelemetry(tripId: string, telemetry: TelemetryUpdateDto): void {
    if (!this.io) return;
    this.io.to(`trip:${tripId}`).emit('telemetry:update', {
      ...telemetry,
      timestamp: telemetry.timestamp || new Date().toISOString(),
    });
  }

  /**
   * Broadcast low battery alert to all co-travelers in a trip room.
   * Triggers when SOC < 15%, includes nearest charger recommendation.
   */
  public emitLowBatteryAlert(tripId: string, alertData: LowBatteryAlertDto): void {
    if (!this.io) return;
    this.io.to(`trip:${tripId}`).emit('trip:low_battery_alert', {
      ...alertData,
      timestamp: new Date().toISOString(),
    });
    logger.warn(
      { tripId, soc: alertData.currentSocPercent, alertLevel: alertData.alertLevel },
      'Low battery alert broadcast to trip room'
    );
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

  public emitSosNewRequest(sosRequest: unknown): void {
    if (!this.io) return;
    this.io.to('sos:support').emit('sos:new_request', {
      request: sosRequest,
      timestamp: new Date().toISOString(),
    });
  }

  public emitSosStatusChanged(ticketId: string, status: string, assignedStaffName?: string | null): void {
    if (!this.io) return;
    this.io.to('sos:support').emit('sos:status_changed', {
      ticketId,
      status,
      assignedStaffName,
      timestamp: new Date().toISOString(),
    });
    this.io.to(`sos:ticket:${ticketId}`).emit('sos:status_changed', {
      ticketId,
      status,
      assignedStaffName,
      timestamp: new Date().toISOString(),
    });
  }
}

export const socketService = new SocketService();
