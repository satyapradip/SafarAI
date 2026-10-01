import { Request, Response, NextFunction } from 'express';
import {
  createTripSchema,
  tripIntentSchema,
  ApiResponse,
  TripDto,
  TripIntentResponse,
  PlanItineraryInput,
  TripItineraryResponse,
} from '@safarai/types';
import { tripService } from '../services/trip.service.js';
import { aiPlanningService } from '../services/ai-planning.service.js';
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

  /**
   * Retrieve trip or synthesized itinerary by ID (supports intent session IDs, demo trips, and saved DB trips)
   * GET /api/v1/trips/:tripId
   */
  public async getTripById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tripId } = req.params;

      // 1. Check Redis for cached trip itinerary
      const cachedItinerary = await redis.get(`trip_itinerary:${tripId}`);
      if (cachedItinerary) {
        const data: TripItineraryResponse = JSON.parse(cachedItinerary);
        res.status(200).json({ success: true, data });
        return;
      }

      // 2. Intent Session ID (e.g. intent_172658...)
      if (tripId.startsWith('intent_')) {
        const cachedIntent = await redis.get(`trip_intent:${tripId}`);
        if (cachedIntent) {
          const parsedIntent: TripIntentResponse = JSON.parse(cachedIntent);
          const { intent } = parsedIntent;
          const planInput: PlanItineraryInput = {
            intentSessionId: tripId,
            origin: intent.origin,
            destination: intent.destination,
            mode: intent.mode,
            startDate: intent.startDate,
            durationDays: intent.durationDays || 2,
            travelerCount: intent.travelerCount || 2,
            budgetTier: intent.budgetTier || 'BALANCED',
            dietaryPreferences: intent.dietaryPreferences || ['PURE_VEG'],
            interests: intent.interests || ['NATURE'],
            startingSocPercent: intent.evParams?.startingSocPercent ?? 85,
            batteryCapacityKwh: intent.evParams?.batteryCapacityKwh ?? 40.5,
            vehicleModel: intent.evParams?.vehicleModel ?? 'Tata Nexon EV Max',
          };

          const itinerary = await aiPlanningService.planItinerary(planInput);
          itinerary.tripId = tripId;
          await redis.set(`trip_itinerary:${tripId}`, JSON.stringify(itinerary), 'EX', 86400);

          res.status(200).json({ success: true, data: itinerary });
          return;
        }
      }

      // 3. Dynamic / Demo / In-Memory Trip fallback (e.g. demo, demo-trip, itinerary, live, active, or any query params)
      const q = req.query;
      const hasQueryParams = Boolean(q.originLat && q.originLng && q.destLat && q.destLng);
      const isDynamicTripId = ['demo', 'demo-trip', 'itinerary', 'live', 'active', 'custom-intent'].includes(tripId);

      if (hasQueryParams || isDynamicTripId) {
        const originLat = q.originLat ? Number(q.originLat) : 19.0657;
        const originLng = q.originLng ? Number(q.originLng) : 72.8688;
        const destLat = q.destLat ? Number(q.destLat) : 18.5913;
        const destLng = q.destLng ? Number(q.destLng) : 73.7389;
        const originName = q.originName ? String(q.originName) : (originLat === 19.0657 ? 'Mumbai BKC' : 'Starting Hub');
        const destName = q.destName ? String(q.destName) : (destLat === 18.5913 ? 'Pune Hinjewadi' : 'Destination Hub');
        const durationDays = q.days ? Math.max(1, Number(q.days)) : 2;

        const demoInput: PlanItineraryInput = {
          intentSessionId: tripId,
          origin: { name: originName, latitude: originLat, longitude: originLng },
          destination: { name: destName, latitude: destLat, longitude: destLng },
          mode: (q.mode as any) || 'EV',
          durationDays,
          travelerCount: q.travelers ? Number(q.travelers) : 2,
          budgetTier: 'BALANCED',
          dietaryPreferences: ['PURE_VEG'],
          interests: ['SCENIC', 'FOOD'],
          startingSocPercent: q.soc ? Number(q.soc) : 85,
          batteryCapacityKwh: 40.5,
          vehicleModel: (q.vehicle as string) || 'Tata Nexon EV Max',
        };
        const itinerary = await aiPlanningService.planItinerary(demoInput);
        itinerary.tripId = tripId;
        res.status(200).json({ success: true, data: itinerary });
        return;
      }

      // 4. Saved Trip from Database
      const dbTrip = await tripService.getTripById(tripId);
      if (dbTrip) {
        const tripInput: PlanItineraryInput = {
          intentSessionId: tripId,
          origin: {
            name: dbTrip.startLocationName,
            latitude: dbTrip.startLatitude,
            longitude: dbTrip.startLongitude,
          },
          destination: {
            name: dbTrip.endLocationName,
            latitude: dbTrip.endLatitude,
            longitude: dbTrip.endLongitude,
          },
          mode: 'EV',
          durationDays: Math.max(1, Math.round(dbTrip.durationMinutes / 480)),
          travelerCount: 2,
          budgetTier: 'BALANCED',
          dietaryPreferences: ['PURE_VEG'],
          interests: ['SCENIC'],
          startingSocPercent: 90,
          batteryCapacityKwh: 40.5,
          vehicleModel: dbTrip.vehicleModel,
        };
        const itinerary = await aiPlanningService.planItinerary(tripInput);
        itinerary.tripId = tripId;
        res.status(200).json({ success: true, data: itinerary });
        return;
      }

      throw new NotFoundError('Trip or Itinerary', tripId);
    } catch (err) {
      next(err);
    }
  }
}

export const tripController = new TripController();

