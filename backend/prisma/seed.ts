import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed]: Starting database seeding...');

  // 1. Clean existing records (in reverse order of dependencies)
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

  console.log('[Seed]: Cleared existing database records.');

  // 2. Create Users
  const passwordHash = await bcrypt.hash('password123', 10);

  const admin = await prisma.user.create({
    data: {
      name: 'System Admin',
      email: 'admin@seatflow.com',
      passwordHash,
      role: 'ADMIN',
    },
  });

  const organiser = await prisma.user.create({
    data: {
      name: 'Event Organiser',
      email: 'organiser@seatflow.com',
      passwordHash,
      role: 'ORGANISER',
    },
  });

  const customer = await prisma.user.create({
    data: {
      name: 'John Doe',
      email: 'customer@seatflow.com',
      passwordHash,
      role: 'CUSTOMER',
    },
  });

  // Additional customers for waitlist seeding
  const customer2 = await prisma.user.create({
    data: {
      name: 'Jane Smith',
      email: 'jane@seatflow.com',
      passwordHash,
      role: 'CUSTOMER',
    },
  });

  console.log('[Seed]: Created demo accounts:');
  console.log(` - Admin: admin@seatflow.com`);
  console.log(` - Organiser: organiser@seatflow.com`);
  console.log(` - Customer 1: customer@seatflow.com`);
  console.log(` - Customer 2: jane@seatflow.com`);

  // 3. Create Venues & Layouts
  // Venue 1: City Arena
  const cityArena = await prisma.venue.create({
    data: {
      name: 'City Arena',
      location: 'Downtown Broadway',
    },
  });

  const premiumCat = await prisma.seatCategory.create({
    data: {
      venueId: cityArena.id,
      name: 'Premium',
      description: 'Front rows with prime viewing',
    },
  });

  const standardCat = await prisma.seatCategory.create({
    data: {
      venueId: cityArena.id,
      name: 'Standard',
      description: 'Regular seating',
    },
  });

  // Generate seats for City Arena: 5 rows (A-E), 8 seats each.
  // Rows A-B: Premium. Rows C-E: Standard.
  const arenaSeats = [];
  const rows = ['A', 'B', 'C', 'D', 'E'];
  for (const row of rows) {
    const isPremium = row === 'A' || row === 'B';
    const categoryId = isPremium ? premiumCat.id : standardCat.id;

    for (let num = 1; num <= 8; num++) {
      arenaSeats.push({
        venueId: cityArena.id,
        row,
        number: num,
        categoryId,
        positionX: num * 50,
        positionY: (rows.indexOf(row) + 1) * 60,
      });
    }
  }
  await prisma.seat.createMany({ data: arenaSeats });

  // Venue 2: Metro Multiplex
  const metroMultiplex = await prisma.venue.create({
    data: {
      name: 'Metro Multiplex',
      location: 'Sector 5 Mall',
    },
  });

  const multiplexStandardCat = await prisma.seatCategory.create({
    data: {
      venueId: metroMultiplex.id,
      name: 'Standard',
      description: 'Standard cinematic seat',
    },
  });

  // Generate seats for Metro Multiplex: 3 rows (A-C), 6 seats each
  const multiplexSeats = [];
  const mpRows = ['A', 'B', 'C'];
  for (const row of mpRows) {
    for (let num = 1; num <= 6; num++) {
      multiplexSeats.push({
        venueId: metroMultiplex.id,
        row,
        number: num,
        categoryId: multiplexStandardCat.id,
        positionX: num * 60,
        positionY: (mpRows.indexOf(row) + 1) * 70,
      });
    }
  }
  await prisma.seat.createMany({ data: multiplexSeats });
  console.log('[Seed]: Created 2 venues and seat structures.');

  // 4. Create Events & ShowSeats
  // Event 1: Interstellar Screening (Metro Multiplex)
  const interstellarDate = new Date();
  interstellarDate.setDate(interstellarDate.getDate() + 5); // 5 days from now
  interstellarDate.setHours(18, 0, 0, 0);

  const event1 = await prisma.event.create({
    data: {
      title: 'Interstellar — Special Screening',
      type: 'MOVIE',
      description: 'Experience Christopher Nolans sci-fi masterpiece back on the big screen.',
      date: interstellarDate,
      startTime: '18:00',
      endTime: '21:00',
      venueId: metroMultiplex.id,
      organiserId: organiser.id,
      status: 'PUBLISHED',
    },
  });

  await prisma.eventCategoryPrice.create({
    data: {
      eventId: event1.id,
      categoryId: multiplexStandardCat.id,
      price: 250.00,
    },
  });

  // Copy seats to ShowSeats for Event 1
  const metroSeats = await prisma.seat.findMany({ where: { venueId: metroMultiplex.id } });
  await prisma.showSeat.createMany({
    data: metroSeats.map((seat) => ({
      eventId: event1.id,
      seatId: seat.id,
      status: 'AVAILABLE',
      price: 250.00,
    })),
  });

  // Event 2: Arijit Singh Live (City Arena)
  const concertDate = new Date();
  concertDate.setDate(concertDate.getDate() + 12); // 12 days from now
  concertDate.setHours(19, 30, 0, 0);

  const event2 = await prisma.event.create({
    data: {
      title: 'Arijit Singh Live',
      type: 'CONCERT',
      description: 'An unforgettable evening of soulful melodies and chart-busting hits.',
      date: concertDate,
      startTime: '19:30',
      endTime: '23:00',
      venueId: cityArena.id,
      organiserId: organiser.id,
      status: 'PUBLISHED',
    },
  });

  await prisma.eventCategoryPrice.createMany({
    data: [
      { eventId: event2.id, categoryId: premiumCat.id, price: 1500.00 },
      { eventId: event2.id, categoryId: standardCat.id, price: 800.00 },
    ],
  });

  // Copy seats to ShowSeats for Event 2
  const arenaSeatsList = await prisma.seat.findMany({ where: { venueId: cityArena.id } });
  await prisma.showSeat.createMany({
    data: arenaSeatsList.map((seat) => ({
      eventId: event2.id,
      seatId: seat.id,
      status: 'AVAILABLE',
      price: seat.categoryId === premiumCat.id ? 1500.00 : 800.00,
    })),
  });

  console.log('[Seed]: Created events and initialized inventories.');
  console.log('[Seed]: Database seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error('[Seed]: Seeding failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
