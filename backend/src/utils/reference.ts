import { prisma } from '../config/db';

export async function generateBookingReference(): Promise<string> {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Avoid confusing chars like O, 0, I, 1
  let reference = '';
  let isUnique = false;

  while (!isUnique) {
    reference = 'SF-';
    for (let i = 0; i < 6; i++) {
      reference += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const existing = await prisma.booking.findUnique({
      where: { bookingReference: reference },
    });

    if (!existing) {
      isUnique = true;
    }
  }

  return reference;
}
