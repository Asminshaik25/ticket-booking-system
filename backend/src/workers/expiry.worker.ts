import { prisma } from '../config/db';
import { SocketService } from '../socket/socket.service';

export class ExpiryWorker {
  private static isRunningHolds = false;
  private static isRunningOffers = false;
  private static timerId: NodeJS.Timeout | null = null;

  static start() {
    console.log('[ExpiryWorker]: Scheduler started. Running cleanup checks every 15 seconds.');
    this.timerId = setInterval(async () => {
      await this.processExpiredHolds();
      await this.processExpiredWaitlistOffers();
    }, 15000);
  }

  static stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
      console.log('[ExpiryWorker]: Scheduler stopped.');
    }
  }

  static async processExpiredHolds() {
    if (this.isRunningHolds) return;
    this.isRunningHolds = true;

    try {
      const now = new Date();

      // 1. Find all expired show seats
      const expiredSeats = await prisma.showSeat.findMany({
        where: {
          status: 'HELD',
          holdExpiresAt: { lt: now },
        },
        select: {
          id: true,
          eventId: true,
        },
      });

      if (expiredSeats.length === 0) {
        this.isRunningHolds = false;
        return;
      }

      console.log(`[ExpiryWorker]: Found ${expiredSeats.length} expired seat holds. Releasing...`);

      const seatIds = expiredSeats.map((s) => s.id);

      // 2. Perform release in database transaction
      await prisma.$transaction(async (tx) => {
        // Reset ShowSeat statuses
        await tx.showSeat.updateMany({
          where: { id: { in: seatIds } },
          data: {
            status: 'AVAILABLE',
            holdExpiresAt: null,
          },
        });

        // Delete associated SeatHold records
        await tx.seatHold.deleteMany({
          where: { showSeatId: { in: seatIds } },
        });
      });

      console.log(`[ExpiryWorker]: Successfully released ${expiredSeats.length} seat holds.`);

      // 3. Group by eventId to broadcast socket updates
      const eventGroups = new Map<string, string[]>();
      expiredSeats.forEach((seat) => {
        const list = eventGroups.get(seat.eventId) || [];
        list.push(seat.id);
        eventGroups.set(seat.eventId, list);
      });

      for (const [eventId, seats] of eventGroups.entries()) {
        SocketService.broadcastSeatUpdate(
          eventId,
          seats.map((seatId) => ({ seatId, status: 'AVAILABLE' }))
        );
      }
    } catch (error) {
      console.error('[ExpiryWorker]: Error running processExpiredHolds:', error);
    } finally {
      this.isRunningHolds = false;
    }
  }

  static async processExpiredWaitlistOffers() {
    if (this.isRunningOffers) return;
    this.isRunningOffers = true;

    try {
      const now = new Date();

      // Find offered waitlist entries that are past their expiration
      const expiredOffers = await prisma.waitlistEntry.findMany({
        where: {
          status: 'OFFERED',
          offerExpiresAt: { lt: now },
        },
        include: {
          offeredSeat: true,
        },
      });

      if (expiredOffers.length === 0) {
        this.isRunningOffers = false;
        return;
      }

      console.log(`[ExpiryWorker]: Found ${expiredOffers.length} expired waitlist offers. Reclaiming...`);

      // We process each expired offer to assign it to the next waiting user (Phase 11)
      for (const offer of expiredOffers) {
        await prisma.$transaction(async (tx) => {
          // 1. Mark this offer as expired
          await tx.waitlistEntry.update({
            where: { id: offer.id },
            data: { status: 'EXPIRED' },
          });

          // 2. Release show seat back to AVAILABLE for now
          // (Phase 11 will link this directly to the next user, but if no users in line, it remains AVAILABLE)
          if (offer.offeredSeatId) {
            await tx.showSeat.update({
              where: { id: offer.offeredSeatId },
              data: {
                status: 'AVAILABLE',
                holdExpiresAt: null,
              },
            });

            // Delete associated seat hold
            await tx.seatHold.deleteMany({
              where: { showSeatId: offer.offeredSeatId },
            });
          }
        });

        // Broadcast that this seat is now available (it might get offered immediately to the next user in Phase 11)
        if (offer.offeredSeatId) {
          SocketService.broadcastSeatUpdate(offer.eventId, [
            { seatId: offer.offeredSeatId, status: 'AVAILABLE' },
          ]);

          // Trigger next waitlist assignment (we will implement this in waitlist service during Phase 11)
          try {
            const { WaitlistService } = await import('../services/waitlist.service');
            await WaitlistService.assignNextInLine(offer.eventId, offer.categoryId, offer.offeredSeatId);
          } catch (e) {
            console.error(`[ExpiryWorker]: Failed to auto-assign seat ${offer.offeredSeatId} to next waitlist user:`, e);
          }
        }
      }

      console.log(`[ExpiryWorker]: Reclaimed and processed ${expiredOffers.length} expired offers.`);
    } catch (error) {
      console.error('[ExpiryWorker]: Error running processExpiredWaitlistOffers:', error);
    } finally {
      this.isRunningOffers = false;
    }
  }
}
