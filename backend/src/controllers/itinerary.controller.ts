import { Request, Response, NextFunction } from 'express';
import { PlanItineraryRequestSchema, ApiResponse } from '@safarai/types';
import { aiPlanningService } from '../services/ai-planning.service.js';
import { weatherService } from '../services/weather.service.js';
import { redis } from '../db/redis.js';

export class ItineraryController {
  /**
   * Plan a multi-day weather-aware itinerary
   * POST /api/v1/itinerary/plan
   */
  async planItinerary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let body = req.body;

      // If intentSessionId provided, hydrate parameters from stored intent session
      if (body.intentSessionId) {
        try {
          const cached = await redis.get(`trip_intent:${body.intentSessionId}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && parsed.intent) {
              body = {
                ...body,
                origin: parsed.intent.origin,
                destination: parsed.intent.destination,
                mode: parsed.intent.mode,
                startDate: parsed.intent.startDate,
                durationDays: parsed.intent.durationDays,
                travelerCount: parsed.intent.travelerCount,
                budgetTier: parsed.intent.budgetTier,
                dietaryPreferences: parsed.intent.dietaryPreferences,
                interests: parsed.intent.interests,
                startingSocPercent: parsed.intent.evParams?.startingSocPercent ?? body.startingSocPercent,
                batteryCapacityKwh: parsed.intent.evParams?.batteryCapacityKwh ?? body.batteryCapacityKwh,
                vehicleModel: parsed.intent.evParams?.vehicleModel ?? body.vehicleModel,
              };
            }
          }
        } catch {
          // Fallback to directly provided body if redis read fails
        }
      }

      const validated = PlanItineraryRequestSchema.parse(body);
      const itinerary = await aiPlanningService.planItinerary(validated);

      const response: ApiResponse<typeof itinerary> = {
        success: true,
        data: itinerary,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Fetch corridor weather forecast
   * GET /api/v1/itinerary/weather?originLat=...&originLng=...&destLat=...&destLng=...
   */
  async getCorridorWeather(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { originLat, originLng, destLat, destLng, date } = req.query;

      if (!originLat || !originLng || !destLat || !destLng) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Coordinates originLat, originLng, destLat, destLng are required',
          },
        });
        return;
      }

      const coords = [
        { latitude: Number(originLat), longitude: Number(originLng), name: 'Origin' },
        { latitude: (Number(originLat) + Number(destLat)) / 2, longitude: (Number(originLng) + Number(destLng)) / 2, name: 'Midpoint' },
        { latitude: Number(destLat), longitude: Number(destLng), name: 'Destination' },
      ];

      const report = await weatherService.getCorridorWeather(coords, typeof date === 'string' ? date : undefined);

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      next(err);
    }
  }
}

export const itineraryController = new ItineraryController();
