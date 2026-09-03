import { Request, Response, NextFunction } from 'express';
import {
  createTripSchema,
  tripIntentSchema,
  ApiResponse,
  TripDto,
  TripIntentResponse,
} from '@safarai/types';
import { tripService } from '../services/trip.service.js';
import { redis } from '../db/redis.js';
import { UnauthorizedError, BadRequestError, NotFoundError } from '../middleware/error.middleware.js';

function calculateEstimatedRoadDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const crowKm = R * c;
  // Account for typical road winding / highway geometry in India (~1.25x crow distance)
  return Math.max(10, Math.round(crowKm * 1.25));
}

export class TripController {
  /**
   * Save Dual-Mode Trip Intent setup session
   */
  public async saveTripIntent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const intent = tripIntentSchema.parse(req.body);

      const distanceKm = calculateEstimatedRoadDistanceKm(
        intent.origin.latitude,
        intent.origin.longitude,
        intent.destination.latitude,
        intent.destination.longitude
      );

      // Average highway speed estimate: ~60 km/h accounting for ghats, traffic, and toll plazas
      const estimatedDriveTimeMinutes = Math.round((distanceKm / 60) * 60);

      // Stops estimate: EV needs charging every ~180-220 km; Petrol needs fuel/stretch every ~250 km
      const recommendedStopsCount = Math.max(
        1,
        Math.round(distanceKm / (intent.mode === 'EV' ? 180 : 250))
      );

      const modeHeadline =
        intent.mode === 'EV'
          ? '⚡ Electric Odyssey — Range Physics & Guaranteed Charging Bays'
          : '🚗 Scenic Explorer — Curated Dhabas, Scenic Corridors & Stays';

      const sessionId = `intent_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

      const tripIntentResponse: TripIntentResponse = {
        sessionId,
        intent,
        distanceKmEstimated: distanceKm,
        estimatedDriveTimeMinutes,
        modeHeadline,
        recommendedStopsCount,
        createdAt: new Date().toISOString(),
      };

      // Cache session in Redis with 24h TTL
      await redis.set(`trip_intent:${sessionId}`, JSON.stringify(tripIntentResponse), 'EX', 86400);

      const response: ApiResponse<TripIntentResponse> = {
        success: true,
        data: tripIntentResponse,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve cached trip intent session
   */
  public async getTripIntent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { sessionId } = req.params;
      const cached = await redis.get(`trip_intent:${sessionId}`);
      if (!cached) {
        throw new NotFoundError('Trip intent session', sessionId);
      }

      const data: TripIntentResponse = JSON.parse(cached);
      const response: ApiResponse<TripIntentResponse> = {
        success: true,
        data,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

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

