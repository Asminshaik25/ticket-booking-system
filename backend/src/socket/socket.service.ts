import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

export class SocketService {
  private static io: SocketIOServer | null = null;

  static initialize(server: HttpServer): SocketIOServer {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        methods: ['GET', 'POST'],
        credentials: true,
      },
    });

    this.io.on('connection', (socket) => {
      // Connect to event-specific rooms
      socket.on('join.event', (eventId: string) => {
        if (eventId) {
          socket.join(`event:${eventId}`);
        }
      });

      socket.on('leave.event', (eventId: string) => {
        if (eventId) {
          socket.leave(`event:${eventId}`);
        }
      });
    });

    return this.io;
  }

  static broadcastSeatUpdate(eventId: string, seats: { seatId: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED' }[]) {
    if (this.io) {
      this.io.to(`event:${eventId}`).emit('seat.updated', {
        eventId,
        seats,
      });
    }
  }
}
