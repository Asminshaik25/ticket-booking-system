import { Request, Response, NextFunction } from 'express';
import { OrganizerService } from '../services/organizer.service';

export class OrganizerController {
  static async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || req.user.role !== 'ORGANISER') {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only organisers can view summaries.' } });
        return;
      }
      const eventId = req.params.id;
      const summary = await OrganizerService.getEventSummary(req.user.id, eventId);
      
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (error) {
      next(error);
    }
  }
}
