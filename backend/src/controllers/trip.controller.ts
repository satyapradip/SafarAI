import { Request, Response, NextFunction } from 'express';
import { createTripSchema, ApiResponse, TripDto } from '@safarai/types';
import { tripService } from '../services/trip.service.js';
import { UnauthorizedError, BadRequestError } from '../middleware/error.middleware.js';

export class TripController {
  public async createTrip(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const parseResult = createTripSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError('Invalid trip payload parameters', parseResult.error.format());
      }

      const trip = await tripService.createTrip(req.user.sub, parseResult.data);

      const response: ApiResponse<TripDto> = {
        success: true,
        data: trip,
      };

      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  public async getTrips(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const trips = await tripService.getUserTrips(req.user.sub);

      const response: ApiResponse<TripDto[]> = {
        success: true,
        data: trips,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const tripController = new TripController();
