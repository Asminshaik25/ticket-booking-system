import { prisma } from '../config/db';
import { NotFoundError } from '../utils/errors';
import { z } from 'zod';

// Zod schema for venue creation
export const createVenueSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Venue name must be at least 2 characters long.'),
    location: z.string().min(2, 'Location must be at least 2 characters long.'),
    seatCategories: z.array(
      z.object({
        name: z.string().min(1, 'Category name is required.'),
        description: z.string().optional(),
      })
    ).min(1, 'At least one seat category is required.'),
    layout: z.object({
      rows: z.array(
        z.object({
          rowName: z.string().min(1, 'Row name is required.'),
          seats: z.array(
            z.object({
              number: z.number().int().positive('Seat number must be a positive integer.'),
              categoryName: z.string().min(1, 'Category name is required for each seat.'),
              positionX: z.number().int().default(0),
              positionY: z.number().int().default(0),
            })
          ).min(1, 'Each row must contain at least one seat.'),
        })
      ).min(1, 'Layout must contain at least one row.'),
    }),
  }),
});

export class VenueService {
  static async createVenue(data: z.infer<typeof createVenueSchema>['body']) {
    return await prisma.$transaction(async (tx) => {
      // 1. Create Venue
      const venue = await tx.venue.create({
        data: {
          name: data.name,
          location: data.location,
        },
      });

      // 2. Create Seat Categories
      const categories = await Promise.all(
        data.seatCategories.map((cat) =>
          tx.seatCategory.create({
            data: {
              venueId: venue.id,
              name: cat.name,
              description: cat.description,
            },
          })
        )
      );

      // Create a map of Category Name -> Category ID for quick lookup
      const categoryMap = new Map<string, string>();
      categories.forEach((cat) => {
        categoryMap.set(cat.name, cat.id);
      });

      // 3. Create Seats
      const seatDataToCreate = [];

      for (const row of data.layout.rows) {
        for (const seat of row.seats) {
          const categoryId = categoryMap.get(seat.categoryName);
          if (!categoryId) {
            throw new Error(`Seat category '${seat.categoryName}' referenced in seat A${seat.number} is not defined in seatCategories list.`);
          }

          seatDataToCreate.push({
            venueId: venue.id,
            row: row.rowName,
            number: seat.number,
            categoryId,
            positionX: seat.positionX,
            positionY: seat.positionY,
          });
        }
      }

      await tx.seat.createMany({
        data: seatDataToCreate,
      });

      // Retrieve full venue details to return
      const fullVenue = await tx.venue.findUnique({
        where: { id: venue.id },
        include: {
          seatCategories: true,
          seats: {
            orderBy: [
              { row: 'asc' },
              { number: 'asc' }
            ]
          }
        },
      });

      return fullVenue;
    });
  }

  static async listVenues() {
    return await prisma.venue.findMany({
      include: {
        seatCategories: true,
        _count: {
          select: { seats: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async getVenueById(id: string) {
    const venue = await prisma.venue.findUnique({
      where: { id },
      include: {
        seatCategories: true,
        seats: {
          include: {
            category: true,
          },
          orderBy: [
            { row: 'asc' },
            { number: 'asc' }
          ]
        },
      },
    });

    if (!venue) {
      throw new NotFoundError('Venue not found.');
    }

    return venue;
  }
}
