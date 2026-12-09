import { Request, Response, NextFunction } from 'express';
import { PlanItineraryRequestSchema, ApiResponse } from '@safarai/types';
import { aiPlanningService } from '../services/ai-planning.service.js';
import { z } from 'zod';
import { weatherService } from '../services/weather.service.js';
import { cacheItinerary, getAccessibleIntent } from '../services/trip-access.service.js';

/** A query-string number: a non-empty string that parses (an empty string is not 0). */
const queryNumber = (min: number, max: number) => z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(max));

const corridorWeatherQuerySchema = z.object({
  originLat: queryNumber(-90, 90),
  originLng: queryNumber(-180, 180),
  destLat: queryNumber(-90, 90),
  destLng: queryNumber(-180, 180),
  date: z.string().max(40).optional(),
});

export class ItineraryController {
  /**
   * Plan a multi-day weather-aware itinerary
   * POST /api/v1/itinerary/plan
   */
  async planItinerary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let body = req.body;
      let ownedSession: string | undefined;

      // If intentSessionId provided, hydrate parameters from the stored intent session. Only a session the
      // caller may use is read; another user's or an unknown session answers 404 rather than being
      // silently replaced by the request body (R1-B).
      if (typeof body?.intentSessionId === 'string' && body.intentSessionId) {
        const stored = await getAccessibleIntent(body.intentSessionId, req.user?.sub);
        const { intent } = stored.response;
        if (req.user && stored.ownerUserId === req.user.sub) ownedSession = body.intentSessionId;
        body = {
          ...body,
          origin: intent.origin,
          destination: intent.destination,
          mode: intent.mode,
          startDate: intent.startDate,
          // The stored plan's departure time unless this request states one.
          departureTime: body.departureTime ?? intent.departureTime,
          durationDays: intent.durationDays,
          travelerCount: intent.travelerCount,
          budgetTier: intent.budgetTier,
          dietaryPreferences: intent.dietaryPreferences,
          interests: intent.interests,
          // R1-G5 (D5): an intent's vehicle facts come from the intent only. A missing value stays missing
          // (EV planning then answers 400 EV_INPUT_REQUIRED); the request body never fills it in.
          startingSocPercent: intent.evParams?.startingSocPercent,
          batteryCapacityKwh: intent.evParams?.batteryCapacityKwh,
          vehicleModel: intent.evParams?.vehicleModel,
        };
      }

      const validated = PlanItineraryRequestSchema.parse(body);
      const itinerary = await aiPlanningService.planItinerary(validated);
      if (ownedSession && req.user) {
        itinerary.tripId = ownedSession;
        await cacheItinerary(ownedSession, req.user.sub, itinerary);
      }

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
      // R1-E: coordinates are validated at runtime (range, parsable); never NaN sent to a provider.
      const parsed = corridorWeatherQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Coordinates originLat, originLng, destLat, destLng are required',
          },
        });
        return;
      }
      const { originLat, originLng, destLat, destLng, date } = parsed.data;

      const coords = [
        { latitude: originLat, longitude: originLng, name: 'Origin' },
        { latitude: (originLat + destLat) / 2, longitude: (originLng + destLng) / 2, name: 'Midpoint' },
        { latitude: destLat, longitude: destLng, name: 'Destination' },
      ];

      const report = await weatherService.getCorridorWeather(coords, date);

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
