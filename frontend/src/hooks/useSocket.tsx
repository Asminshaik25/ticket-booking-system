import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export const useSocket = (
  eventId: string | undefined,
  onSeatUpdated: (data: { eventId: string; seats: { seatId: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED' }[] }) => void
) => {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!eventId) return;

    // Establish WebSocket connection
    const socket = io('/', {
      path: '/socket.io',
      transports: ['websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[Socket]: Connected to WebSocket server.');
      // Join event-specific room
      socket.emit('join.event', eventId);
    });

    // Listen for seat updates from server
    socket.on('seat.updated', (data) => {
      console.log('[Socket]: Received seat update event:', data);
      if (data.eventId === eventId) {
        onSeatUpdated(data);
      }
    });

    socket.on('disconnect', () => {
      console.log('[Socket]: Disconnected from WebSocket server.');
    });

    // Cleanup listeners and leave room on unmount or id change
    return () => {
      if (socket) {
        socket.emit('leave.event', eventId);
        socket.off('seat.updated');
        socket.disconnect();
        socketRef.current = null;
        console.log('[Socket]: Connection closed and cleaned up.');
      }
    };
  }, [eventId, onSeatUpdated]);

  return socketRef.current;
};
