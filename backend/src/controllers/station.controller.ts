import { Request, Response, NextFunction } from 'express';
import { stationService } from '../services/station.service.js';
import {
  stationFilterQuerySchema,
  bookSlotRequestSchema,
  createStationSchema,
  updateStationSchema,
  stationStatusSchema,
} from '@safarai/types';
import { z } from 'zod';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../middleware/error.middleware.js';

const uuidSchema = z.string().uuid();

/**
 * A route id that can name a stored row (R1-E). Anything else is 404 before any query, so ORM validation
 * errors never reach a client and no other row is ever substituted.
 */
function routeId(value: string | undefined, resource: string): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new NotFoundError(resource);
  }
  return parsed.data;
}

/** `?date=` for the slot grid: an ISO date or date-time; absent = today. Invalid is 400, never "today". */
const slotDateSchema = z
  .string()
  .max(40)
  .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), 'Expected an ISO date (YYYY-MM-DD)')
  .optional();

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
      const station = await stationService.getStationById(routeId(req.params.id, 'Charging station'));
      res.status(200).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }

  public async getStationSlots(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = routeId(req.params.id, 'Charging station');
      const parsedDate = slotDateSchema.safeParse(req.query.date);
      if (!parsedDate.success) {
        throw new BadRequestError('Invalid date: expected an ISO date (YYYY-MM-DD)');
      }
      const slots = await stationService.getStationSlotAvailability(id, parsedDate.data ?? new Date().toISOString());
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
      const id = routeId(req.params.id, 'Charging station');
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
      const id = routeId(req.params.id, 'Booking');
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
      const id = routeId(req.params.id, 'Charging station');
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
      const id = routeId(req.params.id, 'Charging station');
      const adminUserId = req.user.sub;
      const status = stationStatusSchema.parse(req.body?.status);
      const station = await stationService.updateStationStatus(adminUserId, id, status);
      res.status(200).json({ success: true, data: station });
    } catch (err) {
      next(err);
    }
  }
}

export const stationController = new StationController();
