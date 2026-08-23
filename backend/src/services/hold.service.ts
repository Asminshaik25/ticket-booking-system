import { prisma } from '../config/db';
import { ConflictError, NotFoundError, AppError } from '../utils/errors';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { SocketService } from '../socket/socket.service';

export const holdSeatsSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid Event ID format.'),
  }),
  body: z.object({
    seatIds: z.array(z.string().uuid('Invalid Seat ID format.'))
      .min(1, 'You must select at least one seat.')
      .max(10, 'You can hold a maximum of 10 seats at a time.'),
  }),
});

const SEAT_HOLD_TTL_SECONDS = parseInt(process.env.SEAT_HOLD_TTL_SECONDS || '600', 10);

export class HoldService {
  static async holdSeats(userId: string, eventId: string, seatIds: string[]) {
    // 1. Verify Event exists
    const event = await prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundError('Event not found.');
    }

    if (event.status !== 'PUBLISHED') {
      throw new AppError(400, 'EVENT_UNAVAILABLE', 'This event is not open for bookings.');
    }

    // Generate token and expiry
    const holdToken = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
    const expiresAt = new Date(Date.now() + SEAT_HOLD_TTL_SECONDS * 1000);

    // 2. Perform hold in transaction with row locking
    const heldSeats = await prisma.$transaction(async (tx) => {
      // Lock the selected seats for this event
      // We query show seats corresponding to the event and the list of showseat ids
      // Note: We use queryRaw because standard Prisma doesn't have FOR UPDATE clause
      const query = Prisma.sql`
        SELECT ss.id, ss.status, ss."holdExpiresAt"
        FROM "ShowSeat" ss
        WHERE ss."eventId" = ${eventId}::uuid
          AND ss.id IN (${Prisma.join(seatIds.map(id => Prisma.sql`${id}::uuid`))})
        FOR UPDATE
      `;
      
      const seats = await tx.$queryRaw<{ id: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED'; holdExpiresAt: Date | null }[]>(query);

      if (seats.length !== seatIds.length) {
        throw new ConflictError('One or more selected seats could not be found.', 'SEAT_NOT_FOUND');
      }

      const now = new Date();

      // Check if ALL selected seats are available
      for (const seat of seats) {
        const isExpired = seat.holdExpiresAt ? seat.holdExpiresAt < now : true;
        const isAvailable = seat.status === 'AVAILABLE' || (seat.status === 'HELD' && isExpired);

        if (!isAvailable) {
          throw new ConflictError('One or more selected seats are no longer available.', 'SEAT_UNAVAILABLE');
        }
      }

      // Update seats to HELD
      await tx.showSeat.updateMany({
        where: {
          id: { in: seatIds },
        },
        data: {
          status: 'HELD',
          holdExpiresAt: expiresAt,
        },
      });

      // Insert SeatHold records
      // First, delete any expired SeatHolds for these seats just in case
      await tx.seatHold.deleteMany({
        where: {
          showSeatId: { in: seatIds },
        },
      });

      // Insert new holds
      const holdData = seatIds.map((showSeatId) => ({
        showSeatId,
        userId,
        holdToken,
        expiresAt,
      }));

      await tx.seatHold.createMany({
        data: holdData,
      });

      return seatIds;
    }, {
      maxWait: 20000,
      timeout: 30000
    });

    // 3. Broadcast real-time update
    SocketService.broadcastSeatUpdate(eventId, heldSeats.map(seatId => ({
      seatId,
      status: 'HELD',
    })));

    return {
      holdToken,
      expiresAt,
      seats: heldSeats,
    };
  }
}
