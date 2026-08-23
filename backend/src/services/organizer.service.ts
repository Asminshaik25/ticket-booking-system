import { prisma } from '../config/db';
import { NotFoundError, AuthorizationError } from '../utils/errors';

export class OrganizerService {
  static async getEventSummary(organiserId: string, eventId: string) {
    // 1. Verify Event exists and belongs to this organiser
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        venue: { select: { name: true } }
      }
    });

    if (!event) {
      throw new NotFoundError('Event not found.');
    }

    if (event.organiserId !== organiserId) {
      throw new AuthorizationError('You do not have permission to view statistics for this event.');
    }

    // 2. Fetch bookings metrics
    const bookings = await prisma.booking.findMany({
      where: { eventId },
      select: {
        status: true,
        totalAmount: true,
      },
    });

    const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
    const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');

    const totalBookings = confirmedBookings.length;
    const cancelledCount = cancelledBookings.length;
    const revenue = confirmedBookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);

    // 3. Count tickets sold (number of seats booked in confirmed bookings)
    const ticketsSold = await prisma.bookingSeat.count({
      where: {
        booking: {
          eventId,
          status: 'CONFIRMED',
        },
      },
    });

    // 4. Fetch seat states count
    const seatCounts = await prisma.showSeat.groupBy({
      by: ['status'],
      where: { eventId },
      _count: { id: true },
    });

    let availableSeats = 0;
    let heldSeats = 0;
    let bookedSeats = 0;

    seatCounts.forEach((group) => {
      if (group.status === 'AVAILABLE') availableSeats = group._count.id;
      if (group.status === 'HELD') heldSeats = group._count.id;
      if (group.status === 'BOOKED') bookedSeats = group._count.id;
    });

    const totalSeats = availableSeats + heldSeats + bookedSeats;
    const occupancyRate = totalSeats > 0 ? (ticketsSold / totalSeats) * 100 : 0;

    // 5. Count waitlist entries
    const waitlistCount = await prisma.waitlistEntry.count({
      where: {
        eventId,
        status: 'WAITING',
      },
    });

    return {
      event: {
        id: event.id,
        title: event.title,
        date: event.date,
        venueName: event.venue.name,
      },
      metrics: {
        totalBookings,
        cancelledBookings: cancelledCount,
        ticketsSold,
        revenue,
        occupancyRate: Number(occupancyRate.toFixed(1)),
        waitlistCount,
      },
      seats: {
        total: totalSeats,
        available: availableSeats,
        held: heldSeats,
        booked: bookedSeats,
      },
    };
  }
}
