import { Request, Response, NextFunction } from 'express';
import { WaitlistService } from '../services/waitlist.service';

export class WaitlistController {
  static async join(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } });
        return;
      }
      
      const { categoryId } = req.body;
      const eventId = req.params.id;

      const result = await WaitlistService.join(req.user.id, eventId, categoryId);
      
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } });
        return;
      }
      const waitlist = await WaitlistService.listUserWaitlist(req.user.id);
      res.status(200).json({
        success: true,
        data: waitlist,
      });
    } catch (error) {
      next(error);
    }
  }

  static async claim(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } });
        return;
      }
      
      const entryId = req.params.id;
      const { idempotencyKey } = req.body;

      const result = await WaitlistService.claimOffer(req.user.id, entryId, idempotencyKey);
      
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } });
        return;
      }
      
      const entryId = req.params.id;
      const result = await WaitlistService.leave(req.user.id, entryId);
      
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
