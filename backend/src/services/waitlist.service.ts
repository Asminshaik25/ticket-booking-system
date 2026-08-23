import { prisma } from '../config/db';
import { ConflictError, NotFoundError, AppError } from '../utils/errors';
import { SocketService } from '../socket/socket.service';
import { BookingService } from './booking.service';
import { z } from 'zod';
import { Prisma } from '@prisma/client';

export const joinWaitlistSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid Event ID format.'),
  }),
  body: z.object({
    categoryId: z.string().uuid('Invalid Category ID format.'),
  }),
});

export const claimWaitlistOfferSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid Waitlist Entry ID format.'),
  }),
  body: z.object({
    idempotencyKey: z.string().uuid('Invalid Idempotency Key format.'),
  }),
});

const WAITLIST_OFFER_TTL_SECONDS = parseInt(process.env.WAITLIST_OFFER_TTL_SECONDS || '300', 10);

export class WaitlistService {
  static async join(userId: string, eventId: string, categoryId: string) {
    // 1. Verify Event exists
    const event = await prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundError('Event not found.');
    }

    // 2. Verify Category exists
    const category = await prisma.seatCategory.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundError('Seat category not found.');
    }

    // 3. Verify category is indeed sold out
    const now = new Date();
    const activeSeatsCount = await prisma.showSeat.count({
      where: {
        eventId,
        seat: { categoryId },
        status: 'AVAILABLE',
      },
    });

    // Also count seats with expired holds because they are technically available
    const expiredHoldsCount = await prisma.showSeat.count({
      where: {
        eventId,
        seat: { categoryId },
        status: 'HELD',
        holdExpiresAt: { lt: now },
      },
    });

    const isAvailable = activeSeatsCount + expiredHoldsCount > 0;
    if (isAvailable) {
      throw new AppError(
        400,
        'SEATS_AVAILABLE',
        'Seats are still available in this category. You should book directly.'
      );
    }

    // 4. Check if user is already in active waitlist
    const existing = await prisma.waitlistEntry.findFirst({
      where: {
        eventId,
        userId,
        categoryId,
        status: { in: ['WAITING', 'OFFERED'] },
      },
    });

    if (existing) {
      throw new ConflictError(
        'You are already on the waitlist for this category.',
        'ALREADY_ON_WAITLIST'
      );
    }

    // 5. Create waitlist entry
    const entry = await prisma.waitlistEntry.create({
      data: {
        eventId,
        userId,
        categoryId,
        status: 'WAITING',
      },
      include: {
        category: true,
      },
    });

    return entry;
  }

  static async leave(userId: string, entryId: string) {
    const entry = await prisma.waitlistEntry.findUnique({
      where: { id: entryId },
    });

    if (!entry) {
      throw new NotFoundError('Waitlist entry not found.');
    }

    if (entry.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to leave this waitlist.');
    }

    if (entry.status !== 'WAITING' && entry.status !== 'OFFERED') {
      throw new ConflictError('Cannot cancel an inactive waitlist entry.', 'INACTIVE_WAITLIST');
    }

    return await prisma.$transaction(async (tx) => {
      // Update status
      const updated = await tx.waitlistEntry.update({
        where: { id: entryId },
        data: { status: 'CANCELLED' },
      });

      // If they had an active offer, release the seat!
      if (entry.status === 'OFFERED' && entry.offeredSeatId) {
        await tx.showSeat.update({
          where: { id: entry.offeredSeatId },
          data: {
            status: 'AVAILABLE',
            holdExpiresAt: null,
          },
        });

        await tx.seatHold.deleteMany({
          where: { showSeatId: entry.offeredSeatId },
        });

        // Trigger auto-assignment of the seat to the next user in line
        setTimeout(async () => {
          try {
            await WaitlistService.assignNextInLine(entry.eventId, entry.categoryId, entry.offeredSeatId!);
          } catch (e) {
            console.error('[WaitlistService]: Error during auto-reassign after waitlist cancellation:', e);
          }
        }, 0);
      }

      return updated;
    });
  }

  static async assignNextInLine(eventId: string, categoryId: string, showSeatId: string) {
    console.log(`[WaitlistService]: Checking waitlist queue for event ${eventId}, category ${categoryId}, seat ${showSeatId}`);

    // Lock and assign next in line inside a transaction
    const offer = await prisma.$transaction(async (tx) => {
      // 1. Lock and verify seat is still AVAILABLE
      const lockQuery = Prisma.sql`
        SELECT ss.id, ss.status, s.id as "seatId", s.row, s.number
        FROM "ShowSeat" ss
        JOIN "Seat" s ON ss."seatId" = s.id
        WHERE ss.id = ${showSeatId}::uuid
        FOR UPDATE
      `;
      const lockedSeats = await tx.$queryRaw<{ id: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED'; seatId: string; row: string; number: number }[]>(lockQuery);
      const seat = lockedSeats[0];

      if (!seat || seat.status !== 'AVAILABLE') {
        console.log('[WaitlistService]: Released seat is no longer AVAILABLE.');
        return null;
      }

      const seatData = {
        id: seat.id,
        seatId: seat.seatId,
        status: seat.status,
        seat: {
          id: seat.seatId,
          row: seat.row,
          number: seat.number,
        }
      };

      // 2. Select next WAITING customer FOR UPDATE (Skip locked avoids conflicts if concurrent cancellations occur)
      const selectQuery = Prisma.sql`
        SELECT id, "userId", "eventId", "categoryId"
        FROM "WaitlistEntry"
        WHERE "eventId" = ${eventId}::uuid
          AND "categoryId" = ${categoryId}::uuid
          AND "status" = 'WAITING'
        ORDER BY "createdAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;

      const nextEntries = await tx.$queryRaw<{ id: string; userId: string; eventId: string; categoryId: string }[]>(selectQuery);

      if (nextEntries.length === 0) {
        console.log('[WaitlistService]: No customers waiting in queue. Seat remains AVAILABLE.');
        return null;
      }

      const entry = nextEntries[0];
      const offerExpiresAt = new Date(Date.now() + WAITLIST_OFFER_TTL_SECONDS * 1000);
      const holdToken = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);

      // 3. Mark waitlist entry as OFFERED
      await tx.waitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: 'OFFERED',
          offeredSeatId: showSeatId,
          offerExpiresAt,
        },
      });

      // 4. Hold the seat for this user
      await tx.showSeat.update({
        where: { id: showSeatId },
        data: {
          status: 'HELD',
          holdExpiresAt: offerExpiresAt,
        },
      });

      // 5. Create SeatHold record mapping it to user and token
      await tx.seatHold.create({
        data: {
          showSeatId,
          userId: entry.userId,
          holdToken,
          expiresAt: offerExpiresAt,
        },
      });

      return {
        entry,
        seat: seatData,
        holdToken,
        offerExpiresAt,
      };
    }, {
      maxWait: 20000,
      timeout: 30000
    });

    if (!offer) return null;

    // 6. Send notification (outside transaction)
    try {
      const user = await prisma.user.findUnique({ where: { id: offer.entry.userId } });
      const event = await prisma.event.findUnique({ where: { id: eventId } });

      if (user && event) {
        const timeLimit = Math.round(WAITLIST_OFFER_TTL_SECONDS / 60);
        console.log(`[WaitlistService]: SENDING WAITLIST EMAIL to ${user.email}`);
        console.log(`
=========================================
WAITLIST TICKET OFFER
=========================================
Hello ${user.name},

A seat has opened up for: ${event.title}!

Seat: ${offer.seat.seat.row}${offer.seat.seat.number}
You have ${timeLimit} minutes to claim this ticket before it is offered to the next customer.

Offer expires at: ${offer.offerExpiresAt.toISOString()}

To claim: Log in to your SeatFlow dashboard and click "Claim Offer"
=========================================
        `);
      }
    } catch (err) {
      console.error('[WaitlistService]: Failed to send waitlist offer notification:', err);
    }

    // 7. Broadcast real-time seat update to HELD
    SocketService.broadcastSeatUpdate(eventId, [
      { seatId: showSeatId, status: 'HELD' },
    ]);

    return offer.entry.id;
  }

  static async claimOffer(userId: string, entryId: string, idempotencyKey: string) {
    const entry = await prisma.waitlistEntry.findUnique({
      where: { id: entryId },
      include: { offeredSeat: true },
    });

    if (!entry) {
      throw new NotFoundError('Waitlist entry not found.');
    }

    if (entry.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'This offer does not belong to you.');
    }

    if (entry.status !== 'OFFERED' || !entry.offeredSeatId) {
      throw new AppError(400, 'INVALID_OFFER_STATE', 'This waitlist offer is not in a claimable state.');
    }

    const now = new Date();
    if (entry.offerExpiresAt && entry.offerExpiresAt < now) {
      throw new AppError(410, 'OFFER_EXPIRED', 'Your waitlist offer has expired.');
    }

    // Fetch the holdToken associated with this offered seat
    const hold = await prisma.seatHold.findUnique({
      where: { showSeatId: entry.offeredSeatId },
    });

    if (!hold || hold.userId !== userId) {
      throw new AppError(400, 'HOLD_INVALID', 'The temporary hold on your seat is invalid.');
    }

    // Confirm booking using standard confirmation flow
    const confirmResult = await BookingService.confirmBooking(
      userId,
      hold.holdToken,
      idempotencyKey
    );

    // Update waitlist entry to BOOKED inside a separate transaction to avoid nesting transactional issues
    await prisma.waitlistEntry.update({
      where: { id: entryId },
      data: { status: 'BOOKED' },
    });

    return confirmResult;
  }

  static async listUserWaitlist(userId: string) {
    return await prisma.waitlistEntry.findMany({
      where: { userId },
      include: {
        event: { include: { venue: true } },
        category: true,
        offeredSeat: { include: { seat: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
