import { prisma } from '../config/db';
import { ConflictError, NotFoundError, AppError } from '../utils/errors';
import { generateBookingReference } from '../utils/reference';
import { NotificationService } from './notification.service';
import { SocketService } from '../socket/socket.service';
import { z } from 'zod';
import { Prisma } from '@prisma/client';

export const confirmBookingSchema = z.object({
  body: z.object({
    holdToken: z.string().min(1, 'Hold token is required.'),
    idempotencyKey: z.string().uuid('Invalid Idempotency Key format.'),
  }),
});

export class BookingService {
  static async confirmBooking(userId: string, holdToken: string, idempotencyKey: string) {
    // 1. Check idempotency first (outside transaction, fast-path read)
    const existingBooking = await prisma.booking.findUnique({
      where: { idempotencyKey },
      include: {
        bookingSeats: {
          include: {
            showSeat: {
              select: { id: true, seatId: true }
            }
          }
        },
        ticket: true,
      },
    });

    if (existingBooking) {
      console.log(`[BookingService]: Idempotent hit for key: ${idempotencyKey}. Returning existing booking.`);
      return {
        booking: existingBooking,
        ticket: existingBooking.ticket,
        isDuplicate: true,
      };
    }

    // 2. Resolve holds and confirm booking inside transaction
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();

      // Find active holds for this token and user
      const holds = await tx.seatHold.findMany({
        where: {
          holdToken,
          userId,
          expiresAt: { gt: now },
        },
        include: {
          showSeat: true,
        },
      });

      if (holds.length === 0) {
        throw new ConflictError(
          'Your seat hold has expired or is invalid. Please select seats again.',
          'HOLD_EXPIRED'
        );
      }

      const showSeatIds = holds.map((h) => h.showSeatId);

      // Lock these ShowSeat rows to prevent concurrent access
      const query = Prisma.sql`
        SELECT ss.id, ss.status, ss.price, ss."eventId", ss."seatId", s."categoryId"
        FROM "ShowSeat" ss
        JOIN "Seat" s ON ss."seatId" = s.id
        WHERE ss.id IN (${Prisma.join(showSeatIds.map((id) => Prisma.sql`${id}::uuid`))})
        FOR UPDATE
      `;
      const lockedSeats = await tx.$queryRaw<{
        id: string;
        status: string;
        price: number;
        eventId: string;
        seatId: string;
        categoryId: string;
      }[]>(query);

      // Verify that seats are still HELD (and not booked by someone else)
      for (const seat of lockedSeats) {
        if (seat.status !== 'HELD') {
          throw new ConflictError(
            'Some of your selected seats are no longer reserved.',
            'SEAT_UNAVAILABLE'
          );
        }
      }

      const totalAmount = lockedSeats.reduce((sum, seat) => sum + Number(seat.price), 0);
      const bookingReference = await generateBookingReference();

      // Create Booking
      const booking = await tx.booking.create({
        data: {
          userId,
          eventId: lockedSeats[0].eventId,
          bookingReference,
          status: 'CONFIRMED',
          totalAmount,
          idempotencyKey,
        },
      });

      // Create BookingSeats
      const bookingSeatData = lockedSeats.map((seat) => ({
        bookingId: booking.id,
        showSeatId: seat.id,
        price: seat.price,
      }));

      await tx.bookingSeat.createMany({
        data: bookingSeatData,
      });

      // Update ShowSeats to BOOKED
      await tx.showSeat.updateMany({
        where: { id: { in: showSeatIds } },
        data: {
          status: 'BOOKED',
          holdExpiresAt: null,
        },
      });

      // Remove SeatHold records
      await tx.seatHold.deleteMany({
        where: { id: { in: holds.map((h) => h.id) } },
      });

      return {
        booking,
        seats: lockedSeats,
      };
    });

    const { booking, seats } = result;

    // 3. Post-Transaction tasks (QR and Email sending)
    // Run outside of db transaction block to prevent holding connection pools open during slow external network calls
    let ticket = null;
    try {
      const qrPayload = booking.bookingReference;
      const qrDataUrl = await NotificationService.generateQrCode(qrPayload);

      // Save ticket details to database
      ticket = await prisma.ticket.create({
        data: {
          bookingId: booking.id,
          qrReference: qrPayload,
          qrPayload: qrDataUrl,
        },
      });

      // Fetch customer and event details to build the confirmation email
      const user = await prisma.user.findUnique({ where: { id: userId } });
      const event = await prisma.event.findUnique({
        where: { id: booking.eventId },
        include: { venue: true },
      });

      if (user && event) {
        // Let's retrieve row and number of seats to make email beautiful
        const detailedSeats = await prisma.showSeat.findMany({
          where: { id: { in: seats.map(s => s.id) } },
          include: { seat: true }
        });
        const seatCodes = detailedSeats.map(ds => `${ds.seat.row}${ds.seat.number}`);

        const emailSent = await NotificationService.sendBookingConfirmationEmail(
          user.email,
          user.name,
          {
            bookingReference: booking.bookingReference,
            eventTitle: event.title,
            eventDate: event.date,
            startTime: event.startTime,
            venueName: event.venue.name,
            seats: seatCodes,
            totalAmount: Number(booking.totalAmount),
          },
          qrDataUrl
        );

        if (emailSent) {
          await prisma.ticket.update({
            where: { id: ticket.id },
            data: { emailSentAt: new Date() },
          });
        }
      }
    } catch (err) {
      console.error('[BookingService]: Error during post-booking email notification:', err);
      // Notice we do NOT fail the booking confirmation here. Booking and Email are decoupled.
    }

    // 4. Broadcast real-time update
    SocketService.broadcastSeatUpdate(
      booking.eventId,
      seats.map((seat) => ({ seatId: seat.id, status: 'BOOKED' }))
    );

    return {
      booking,
      ticket,
      isDuplicate: false,
    };
  }

  static async cancelBooking(userId: string, bookingId: string) {
    // 1. Transaction to update booking status and free show seats
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          bookingSeats: {
            include: {
              showSeat: {
                include: {
                  seat: true
                }
              }
            }
          },
        },
      });

      if (!booking) {
        throw new NotFoundError('Booking not found.');
      }

      if (booking.userId !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to cancel this booking.');
      }

      if (booking.status === 'CANCELLED') {
        throw new ConflictError('This booking is already cancelled.', 'ALREADY_CANCELLED');
      }

      // Lock booking record
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
        },
      });

      const showSeatIds = booking.bookingSeats.map((bs) => bs.showSeatId);

      // Revert ShowSeats to AVAILABLE
      await tx.showSeat.updateMany({
        where: { id: { in: showSeatIds } },
        data: {
          status: 'AVAILABLE',
          holdExpiresAt: null,
        },
      });

      return {
        eventId: booking.eventId,
        bookingSeats: booking.bookingSeats.map((bs) => ({
          showSeatId: bs.showSeatId,
          categoryId: bs.showSeat.seat.categoryId,
        })),
      };
    });

    const { eventId, bookingSeats } = result;

    // 2. Broadcast socket updates
    SocketService.broadcastSeatUpdate(
      eventId,
      bookingSeats.map((bs) => ({ seatId: bs.showSeatId, status: 'AVAILABLE' }))
    );

    // 3. Trigger waitlist queue assignments for each freed seat!
    // Done asynchronously so we don't block the cancellation request
    for (const seat of bookingSeats) {
      try {
        const { WaitlistService } = await import('./waitlist.service');
        await WaitlistService.assignNextInLine(eventId, seat.categoryId, seat.showSeatId);
      } catch (err) {
        console.error(`[BookingService]: Failed to assign released seat ${seat.showSeatId} to waitlist:`, err);
      }
    }

    return { success: true };
  }

  static async listUserBookings(userId: string) {
    return await prisma.booking.findMany({
      where: { userId },
      include: {
        event: {
          include: { venue: true },
        },
        bookingSeats: {
          include: {
            showSeat: {
              include: { seat: true },
            },
          },
        },
        ticket: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async getBookingById(userId: string, bookingId: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: {
          include: { venue: true },
        },
        bookingSeats: {
          include: {
            showSeat: {
              include: { seat: true },
            },
          },
        },
        ticket: true,
      },
    });

    if (!booking) {
      throw new NotFoundError('Booking not found.');
    }

    if (booking.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this booking.');
    }

    return booking;
  }
}
