import { Request, Response, NextFunction } from 'express';
import { HoldService } from '../services/hold.service';

export class HoldController {
  static async hold(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } });
        return;
      }
      
      const { seatIds } = req.body;
      const eventId = req.params.id;

      const result = await HoldService.holdSeats(req.user.id, eventId, seatIds);
      
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
