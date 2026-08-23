import { Router } from 'express';
import { OrganizerController } from '../controllers/organizer.controller';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.get(
  '/events/:id/summary',
  authenticate,
  requireRole(['ORGANISER']),
  OrganizerController.getSummary
);

export default router;
