import { Request, Response, NextFunction } from 'express';
import { EventService } from '../services/event.service';

export class EventController {
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || req.user.role !== 'ORGANISER') {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only organisers can create events.' } });
        return;
      }
      const event = await EventService.createEvent(req.user.id, req.body);
      res.status(201).json({
        success: true,
        data: event,
      });
    } catch (error) {
      next(error);
    }
  }

  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const events = await EventService.listEvents(req.query as any);
      res.status(200).json({
        success: true,
        data: events,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const event = await EventService.getEventById(req.params.id);
      res.status(200).json({
        success: true,
        data: event,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getSeats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const seats = await EventService.getEventSeats(req.params.id);
      res.status(200).json({
        success: true,
        data: seats,
      });
    } catch (error) {
      next(error);
    }
  }
}
