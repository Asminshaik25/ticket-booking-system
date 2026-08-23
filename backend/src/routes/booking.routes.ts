import { Router } from 'express';
import { BookingController } from '../controllers/booking.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { confirmBookingSchema } from '../services/booking.service';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole(['CUSTOMER']),
  validate(confirmBookingSchema),
  BookingController.confirm
);

router.get(
  '/',
  authenticate,
  requireRole(['CUSTOMER']),
  BookingController.list
);

router.get(
  '/:id',
  authenticate,
  requireRole(['CUSTOMER']),
  BookingController.getById
);

router.post(
  '/:id/cancel',
  authenticate,
  requireRole(['CUSTOMER']),
  BookingController.cancel
);

export default router;
