import { Router } from 'express';
import { EventController } from '../controllers/event.controller';
import { HoldController } from '../controllers/hold.controller';
import { WaitlistController } from '../controllers/waitlist.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createEventSchema, eventFilterSchema } from '../services/event.service';
import { holdSeatsSchema } from '../services/hold.service';
import { joinWaitlistSchema } from '../services/waitlist.service';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole(['ORGANISER']),
  validate(createEventSchema),
  EventController.create
);

router.get(
  '/',
  validate(eventFilterSchema),
  EventController.list
);

router.get(
  '/:id',
  EventController.getById
);

router.get(
  '/:id/seats',
  EventController.getSeats
);

router.post(
  '/:id/holds',
  authenticate,
  requireRole(['CUSTOMER']),
  validate(holdSeatsSchema),
  HoldController.hold
);

router.post(
  '/:id/waitlist',
  authenticate,
  requireRole(['CUSTOMER']),
  validate(joinWaitlistSchema),
  WaitlistController.join
);

export default router;
