import { Request, Response, NextFunction } from 'express';
import { VenueService } from '../services/venue.service';

export class VenueController {
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const venue = await VenueService.createVenue(req.body);
      res.status(201).json({
        success: true,
        data: venue,
      });
    } catch (error) {
      next(error);
    }
  }

  static async list(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const venues = await VenueService.listVenues();
      res.status(200).json({
        success: true,
        data: venues,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const venue = await VenueService.getVenueById(req.params.id);
      res.status(200).json({
        success: true,
        data: venue,
      });
    } catch (error) {
      next(error);
    }
  }
}
