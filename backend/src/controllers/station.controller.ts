import { Request, Response, NextFunction } from 'express';
import { stationService } from '../services/station.service.js';
import {
  stationFilterQuerySchema,
  bookSlotRequestSchema,
  createStationSchema,
  updateStationSchema,
  stationStatusSchema,
} from '@safarai/types';
import { UnauthorizedError } from '../middleware/error.middleware.js';

export class StationController {
  public async getStations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedQuery = stationFilterQuerySchema.parse(req.query);
      const stations = await stationService.listStations(parsedQuery);
      res.status(200).json({ success: true, data: stations });
    } catch (err) {
      next(err);
    }
  }

  public async getStationById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const station = await stationService.getStationById(id);
      res.status(200).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }

  public async getStationSlots(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const date = (req.query.date as string) || new Date().toISOString();
      const slots = await stationService.getStationSlotAvailability(id, date);
      res.status(200).json({ success: true, data: slots });
    } catch (err) {
      next(err);
    }
  }

  public async bookStationSlot(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const { id } = req.params;
      const userId = req.user.sub;
      const body = bookSlotRequestSchema.parse(req.body);
      const booking = await stationService.bookSlot(userId, id, body);
      res.status(201).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  public async cancelBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const { id } = req.params;
      const userId = req.user.sub;
      const result = await stationService.cancelBooking(userId, id);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  public async getUserBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const userId = req.user.sub;
      const bookings = await stationService.getUserBookings(userId);
      res.status(200).json({ success: true, data: bookings });
    } catch (err) {
      next(err);
    }
  }

  public async getAdminStations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const adminUserId = req.user.sub;
      const stations = await stationService.getAdminStations(adminUserId);
      res.status(200).json({ success: true, data: stations });
    } catch (err) {
      next(err);
    }
  }

  public async createStation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const adminUserId = req.user.sub;
      const body = createStationSchema.parse(req.body);
      const station = await stationService.createStation(adminUserId, body);
      res.status(201).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }

  public async updateStation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const { id } = req.params;
      const adminUserId = req.user.sub;
      const body = updateStationSchema.parse(req.body);
      const station = await stationService.updateStation(adminUserId, id, body);
      res.status(200).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }

  public async updateStationStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const { id } = req.params;
      const adminUserId = req.user.sub;
      const status = stationStatusSchema.parse(req.body.status);
      const station = await stationService.updateStationStatus(adminUserId, id, status);
      res.status(200).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }
}

export const stationController = new StationController();
