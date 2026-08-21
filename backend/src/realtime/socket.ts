import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';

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

  public emitStationOccupancyChanged(stationId: string, availableSlots: number, status: string): void {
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
