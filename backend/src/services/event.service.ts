import { prisma } from '../config/db';
import { NotFoundError } from '../utils/errors';
import { z } from 'zod';

// Zod validation schemas
export const createEventSchema = z.object({
  body: z.object({
    title: z.string().min(2, 'Event title must be at least 2 characters long.'),
    type: z.enum(['MOVIE', 'CONCERT']),
    description: z.string().optional(),
    date: z.string().transform((str) => new Date(str)),
    startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Start time must be in HH:MM format.'),
    endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'End time must be in HH:MM format.'),
    venueId: z.string().uuid('Invalid Venue ID format.'),
    categoryPrices: z.array(
      z.object({
        categoryName: z.string().min(1, 'Category name is required.'),
        price: z.number().positive('Price must be a positive number.'),
      })
    ).min(1, 'At least one category price is required.'),
  }),
});

export const eventFilterSchema = z.object({
  query: z.object({
    search: z.string().optional(),
    type: z.enum(['MOVIE', 'CONCERT']).optional(),
    venueId: z.string().uuid().optional(),
    date: z.string().optional(),
  }),
});

export class EventService {
  static async createEvent(organiserId: string, data: z.infer<typeof createEventSchema>['body']) {
    // 1. Verify venue exists and get categories
    const venue = await prisma.venue.findUnique({
      where: { id: data.venueId },
      include: {
        seatCategories: true,
        seats: true,
      },
    });

    if (!venue) {
      throw new NotFoundError('Selected venue does not exist.');
    }

    if (venue.seats.length === 0) {
      throw new Error('Cannot create an event for a venue with no seats.');
    }

    // Map Category Name -> ID
    const categoryMap = new Map<string, string>();
    venue.seatCategories.forEach((cat) => {
      categoryMap.set(cat.name, cat.id);
    });

    // Verify all prices target valid categories
    data.categoryPrices.forEach((cp) => {
      if (!categoryMap.has(cp.categoryName)) {
        throw new Error(`Category '${cp.categoryName}' does not exist in venue '${venue.name}'.`);
      }
    });

    // 2. Perform event creation and showseat inventory copy in a transaction
    return await prisma.$transaction(async (tx) => {
      // Create the event
      const event = await tx.event.create({
        data: {
          title: data.title,
          type: data.type,
          description: data.description,
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          venueId: data.venueId,
          organiserId,
          status: 'PUBLISHED', // Auto publish for testing/demo convenience
        },
      });

      // Create event category prices
      const priceData = data.categoryPrices.map((cp) => ({
        eventId: event.id,
        categoryId: categoryMap.get(cp.categoryName)!,
        price: cp.price,
      }));

      await tx.eventCategoryPrice.createMany({
        data: priceData,
      });

      // Create standard mapping of Category ID -> Price
      const categoryPriceMap = new Map<string, number>();
      data.categoryPrices.forEach((cp) => {
        const id = categoryMap.get(cp.categoryName)!;
        categoryPriceMap.set(id, cp.price);
      });

      // 3. Generate ShowSeat inventory
      const showSeatData = venue.seats.map((seat) => {
        const price = categoryPriceMap.get(seat.categoryId) || 0;
        return {
          eventId: event.id,
          seatId: seat.id,
          status: 'AVAILABLE' as const,
          price,
        };
      });

      await tx.showSeat.createMany({
        data: showSeatData,
      });

      return await tx.event.findUnique({
        where: { id: event.id },
        include: {
          categoryPrices: {
            include: {
              category: true,
            },
          },
          venue: {
            select: { name: true, location: true },
          },
        },
      });
    });
  }

  static async listEvents(filters: z.infer<typeof eventFilterSchema>['query']) {
    const where: any = {
      status: 'PUBLISHED',
    };

    if (filters.search) {
      where.title = {
        contains: filters.search,
        mode: 'insensitive',
      };
    }

    if (filters.type) {
      where.type = filters.type;
    }

    if (filters.venueId) {
      where.venueId = filters.venueId;
    }

    if (filters.date) {
      const searchDate = new Date(filters.date);
      const startOfDay = new Date(searchDate.setHours(0, 0, 0, 0));
      const endOfDay = new Date(searchDate.setHours(23, 5, 59, 999));
      where.date = {
        gte: startOfDay,
        lte: endOfDay,
      };
    }

    return await prisma.event.findMany({
      where,
      include: {
        venue: {
          select: { name: true, location: true },
        },
        categoryPrices: {
          select: {
            price: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { date: 'asc' },
    });
  }

  static async getEventById(id: string) {
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        venue: {
          select: { name: true, location: true },
        },
        categoryPrices: {
          include: {
            category: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundError('Event not found.');
    }

    return event;
  }

  static async getEventSeats(eventId: string) {
    // 1. Verify event exists
    const event = await prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundError('Event not found.');
    }

    // 2. Fetch ShowSeat state map
    const showSeats = await prisma.showSeat.findMany({
      where: { eventId },
      include: {
        seat: {
          include: {
            category: true,
          },
        },
      },
      orderBy: [
        { seat: { row: 'asc' } },
        { seat: { number: 'asc' } },
      ],
    });

    return showSeats.map((ss) => ({
      id: ss.id,
      seatId: ss.seat.id,
      row: ss.seat.row,
      number: ss.seat.number,
      categoryId: ss.seat.categoryId,
      categoryName: ss.seat.category.name,
      positionX: ss.seat.positionX,
      positionY: ss.seat.positionY,
      status: ss.status,
      price: ss.price,
      holdExpiresAt: ss.holdExpiresAt,
    }));
  }
}
