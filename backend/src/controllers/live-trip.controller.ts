import type { Request, Response, NextFunction } from 'express';
import {
  startLiveTripRequestSchema,
  tripLocationRequestSchema,
  tripTransitionRequestSchema,
  type ApiResponse,
  type LiveTripDto,
  type TripLocationResult,
  type TripTransitionResult,
} from '@safarai/types';
import { liveTripService } from '../services/live-trip.service.js';
import { BadRequestError, UnauthorizedError } from '../middleware/error.middleware.js';

/**
 * Live Trip REST (Phase 8, DEC-068). Signed-in owner only: the user id comes from the verified access token,
 * never from the body (the request schemas are strict, so a body `userId` is a 400).
 */
export class LiveTripController {
  /** POST /trips/live — 201 when created, 200 when the plan already has the caller's trip. */
  async start(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const parsed = startLiveTripRequestSchema.safeParse(req.body);
      if (!parsed.success) throw new BadRequestError('Invalid live trip request', parsed.error.format());
      const { trip, created } = await liveTripService.startFromPlan(req.user, parsed.data);
      const body: ApiResponse<LiveTripDto> = { success: true, data: trip };
      res.status(created ? 201 : 200).json(body);
    } catch (err) {
      next(err);
    }
  }

  /** GET /trips/:tripId/live */
  async get(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const trip = await liveTripService.getLive(req.user.sub, req.params.tripId);
      const body: ApiResponse<LiveTripDto> = { success: true, data: trip };
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  }

  /** POST /trips/:tripId/transition */
  async transition(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const parsed = tripTransitionRequestSchema.safeParse(req.body);
      if (!parsed.success) throw new BadRequestError('Invalid trip transition', parsed.error.format());
      const result = await liveTripService.transition(req.user.sub, req.params.tripId, parsed.data);
      const body: ApiResponse<TripTransitionResult> = { success: true, data: result };
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  }

  /** POST /trips/:tripId/location */
  async location(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const parsed = tripLocationRequestSchema.safeParse(req.body);
      // The rejected values are not echoed back (they are coordinates); only the failing field names are.
      if (!parsed.success) {
        throw new BadRequestError('Invalid location', { fields: Object.keys(parsed.error.flatten().fieldErrors) });
      }
      const result = await liveTripService.recordLocation(req.user.sub, req.params.tripId, parsed.data);
      const body: ApiResponse<TripLocationResult> = { success: true, data: result };
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  }
}

export const liveTripController = new LiveTripController();
