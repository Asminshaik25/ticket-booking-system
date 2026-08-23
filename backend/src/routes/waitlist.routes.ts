import { Router } from 'express';
import { WaitlistController } from '../controllers/waitlist.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { claimWaitlistOfferSchema } from '../services/waitlist.service';

const router = Router();

router.get(
  '/',
  authenticate,
  requireRole(['CUSTOMER']),
  WaitlistController.list
);

router.post(
  '/:id/claim',
  authenticate,
  requireRole(['CUSTOMER']),
  validate(claimWaitlistOfferSchema),
  WaitlistController.claim
);

router.post(
  '/:id/cancel',
  authenticate,
  requireRole(['CUSTOMER']),
  WaitlistController.cancel
);

export default router;
