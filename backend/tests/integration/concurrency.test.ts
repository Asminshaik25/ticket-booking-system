import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../../src/config/db';
import { HoldService } from '../../src/services/hold.service';
import { WaitlistService } from '../../src/services/waitlist.service';
import { BookingService } from '../../src/services/booking.service';
import bcrypt from 'bcryptjs';

describe('SeatFlow Concurrency & Lock Testing', () => {
  let customerA: any;
  let customerB: any;
  let venue: any;
  let category: any;
  let event: any;
  let showSeat: any;

  beforeAll(async () => {
    // 1. Clean database
    await prisma.ticket.deleteMany();
    await prisma.bookingSeat.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.seatHold.deleteMany();
    await prisma.waitlistEntry.deleteMany();
    await prisma.showSeat.deleteMany();
    await prisma.eventCategoryPrice.deleteMany();
    await prisma.event.deleteMany();
    await prisma.seat.deleteMany();
    await prisma.seatCategory.deleteMany();
    await prisma.venue.deleteMany();
    await prisma.user.deleteMany();

    // 2. Seed test environment
    const passwordHash = await bcrypt.hash('password123', 4); // Low salt for fast test runs

    customerA = await prisma.user.create({
      data: { name: 'Customer A', email: 'test.a@example.com', passwordHash, role: 'CUSTOMER' },
    });

    customerB = await prisma.user.create({
      data: { name: 'Customer B', email: 'test.b@example.com', passwordHash, role: 'CUSTOMER' },
    });

    const organiser = await prisma.user.create({
      data: { name: 'Organiser', email: 'test.organiser@example.com', passwordHash, role: 'ORGANISER' },
    });

    venue = await prisma.venue.create({
      data: { name: 'Test Hall', location: 'Test Room 1' },
    });

    category = await prisma.seatCategory.create({
      data: { venueId: venue.id, name: 'Standard', description: 'Standard seats' },
    });

    const seat = await prisma.seat.create({
      data: { venueId: venue.id, row: 'A', number: 1, categoryId: category.id, positionX: 0, positionY: 0 },
    });

    event = await prisma.event.create({
      data: {
        title: 'Concurrent Race Movie',
        type: 'MOVIE',
        date: new Date(Date.now() + 86400000), // tomorrow
        startTime: '19:00',
        endTime: '22:00',
        venueId: venue.id,
        organiserId: organiser.id,
        status: 'PUBLISHED',
      },
    });

    await prisma.eventCategoryPrice.create({
      data: { eventId: event.id, categoryId: category.id, price: 100.00 },
    });

    showSeat = await prisma.showSeat.create({
      data: { eventId: event.id, seatId: seat.id, status: 'AVAILABLE', price: 100.00 },
    });
  }, 30000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should guarantee that only ONE customer can successfully hold the same seat at the same time', async () => {
    let successCount = 0;
    let failureCount = 0;
    let failureError: any = null;

    // Trigger concurrent holds for Customer A and Customer B on A1
    const results = await Promise.allSettled([
      HoldService.holdSeats(customerA.id, event.id, [showSeat.id]),
      HoldService.holdSeats(customerB.id, event.id, [showSeat.id]),
    ]);

    results.forEach((res) => {
      if (res.status === 'fulfilled') {
        successCount++;
      } else {
        failureCount++;
        failureError = res.reason;
      }
    });

    // Exactly one hold must succeed, and the other must be rejected
    expect(successCount).toBe(1);
    expect(failureCount).toBe(1);

    // Verify error code is SEAT_UNAVAILABLE
    expect(failureError).toBeDefined();
    expect(failureError.code).toBe('SEAT_UNAVAILABLE');
    expect(failureError.statusCode).toBe(409);

    // Verify DB state shows seat is HELD
    const checkSeat = await prisma.showSeat.findUnique({
      where: { id: showSeat.id },
    });
    expect(checkSeat?.status).toBe('HELD');
  }, 30000);

  it('should prevent waitlist assignment race conditions when a seat becomes available', async () => {
    // 1. Reset seat to AVAILABLE
    await prisma.seatHold.deleteMany();
    await prisma.showSeat.update({
      where: { id: showSeat.id },
      data: { status: 'AVAILABLE', holdExpiresAt: null },
    });

    // 2. Put Customer A and Customer B on the waitlist
    // (Jane is first, Customer B is second)
    const entry1 = await prisma.waitlistEntry.create({
      data: { eventId: event.id, userId: customerA.id, categoryId: category.id, status: 'WAITING', createdAt: new Date(Date.now() - 1000) },
    });

    const entry2 = await prisma.waitlistEntry.create({
      data: { eventId: event.id, userId: customerB.id, categoryId: category.id, status: 'WAITING', createdAt: new Date() },
    });

    // 3. Trigger concurrent queue assignments
    // (Simulate if two separate events release the seat or two worker instances run at once)
    const assignResults = await Promise.all([
      WaitlistService.assignNextInLine(event.id, category.id, showSeat.id),
      WaitlistService.assignNextInLine(event.id, category.id, showSeat.id),
    ]);

    // Check how many times the seat got offered (exactly 1 transaction should successfully claim it for Customer A)
    // The second call should return null because the seat is locked and status updated to HELD
    const validOffers = assignResults.filter(r => r !== null);
    expect(validOffers.length).toBe(1);

    // Verify Customer A got the offer (earliest queue entry)
    const updatedEntry1 = await prisma.waitlistEntry.findUnique({ where: { id: entry1.id } });
    const updatedEntry2 = await prisma.waitlistEntry.findUnique({ where: { id: entry2.id } });

    expect(updatedEntry1?.status).toBe('OFFERED');
    expect(updatedEntry1?.offeredSeatId).toBe(showSeat.id);
    expect(updatedEntry2?.status).toBe('WAITING'); // Remains waiting
  }, 30000);
});
