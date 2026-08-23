import { Router } from 'express';
import { VenueController } from '../controllers/venue.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createVenueSchema } from '../services/venue.service';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole(['ADMIN']),
  validate(createVenueSchema),
  VenueController.create
);

router.get(
  '/',
  authenticate,
  requireRole(['ADMIN', 'ORGANISER']),
  VenueController.list
);

router.get(
  '/:id',
  authenticate,
  requireRole(['ADMIN', 'ORGANISER']),
  VenueController.getById
);

export default router;
