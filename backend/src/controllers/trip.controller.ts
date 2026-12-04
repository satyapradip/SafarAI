import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  createTripSchema,
  tripListQuerySchema,
  tripIntentSchema,
  tripJournalSchema,
  ApiResponse,
  TripDto,
  TripIntentResponse,
  PlanItineraryInput,
} from '@safarai/types';
import { tripService } from '../services/trip.service.js';
import { vehicleService } from '../services/vehicle.service.js';
import { aiPlanningService } from '../services/ai-planning.service.js';
import { config } from '../config/index.js';
import {
  cacheItinerary,
  findAccessibleIntent,
  findCachedItinerary,
  getAccessibleIntent,
  isIntentSessionId,
  newIntentSessionId,
  saveIntentSession,
} from '../services/trip-access.service.js';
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
  public async getJournal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const data = await tripService.getJournal(req.params.tripId, req.user.sub);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  public async saveJournal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const data = await tripService.saveJournal(req.params.tripId, req.user.sub, tripJournalSchema.parse(req.body));
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Save Dual-Mode Trip Intent setup session
   */
  public async saveTripIntent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const intent = tripIntentSchema.parse(req.body);
      if (intent.evParams?.savedVehicleId) {
        if (!req.user) throw new UnauthorizedError();
        await vehicleService.getAccessibleVehicle(intent.evParams.savedVehicleId, req.user, 'WRITE');
      }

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
          ? '⚡ Electric trip: route, energy and charging check'
          : '🚗 Road trip: route and day plan';

      const sessionId = newIntentSessionId();

      const tripIntentResponse: TripIntentResponse = {
        sessionId,
        intent,
        distanceKmEstimated: distanceKm,
        estimatedDriveTimeMinutes,
        modeHeadline,
        recommendedStopsCount,
        createdAt: new Date().toISOString(),
      };

      // Cached 24h, recorded against the signed-in creator (R1-B); a guest session has no owner.
      await saveIntentSession(tripIntentResponse, req.user?.sub ?? null);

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
   * Retrieve cached trip intent session. Another user's session answers 404 like a missing one (R1-B).
   */
  public async getTripIntent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { response: data } = await getAccessibleIntent(req.params.sessionId, req.user?.sub);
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

      const trip = await tripService.createTrip(req.user, parseResult.data);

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

      const trips = await tripService.getUserTrips(req.user.sub, tripListQuerySchema.parse(req.query));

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
      const callerUserId = req.user?.sub;

      // 1-2. Intent session: only the session's creator (or anyone holding a guest session id) may read
      // its itinerary (R1-B). Another user's session answers 404 below, like a missing one.
      if (isIntentSessionId(tripId)) {
        const accessible = await findAccessibleIntent(tripId, callerUserId);
        if (accessible) {
          const cachedItinerary = await findCachedItinerary(tripId, callerUserId);
          if (cachedItinerary) {
            res.status(200).json({ success: true, data: cachedItinerary });
            return;
          }

          const { intent } = accessible.response;
          const planInput: PlanItineraryInput = {
            intentSessionId: tripId,
            origin: intent.origin,
            destination: intent.destination,
            mode: intent.mode,
            startDate: intent.startDate,
            departureTime: intent.departureTime,
            durationDays: intent.durationDays || 2,
            travelerCount: intent.travelerCount || 2,
            budgetTier: intent.budgetTier || 'BALANCED',
            dietaryPreferences: intent.dietaryPreferences || ['PURE_VEG'],
            interests: intent.interests || ['NATURE'],
            // Vehicle facts come only from the intent; EV planning rejects missing values.
            startingSocPercent: intent.evParams?.startingSocPercent,
            batteryCapacityKwh: intent.evParams?.batteryCapacityKwh,
            vehicleModel: intent.evParams?.vehicleModel,
          };

          const itinerary = await aiPlanningService.planItinerary(planInput);
          itinerary.tripId = tripId;
          await cacheItinerary(tripId, accessible.ownerUserId, itinerary);

          res.status(200).json({ success: true, data: itinerary });
          return;
        }
      }

      if (z.string().uuid().safeParse(tripId).success) {
        const trip = callerUserId ? await tripService.getTripById(tripId, callerUserId) : null;
        if (!trip) throw new NotFoundError('Trip');
        res.json({ success: true, data: trip });
        return;
      }

      // 3. DEMO ONLY: demo trip ids or ad-hoc query-param trips with a hardcoded demo vehicle.
      // Disabled unless DEMO_MODE is explicitly enabled, so production never treats an arbitrary
      // trip id as a demo trip.
      const q = req.query;
      const hasQueryParams = Boolean(q.originLat && q.originLng && q.destLat && q.destLng);
      const isDynamicTripId = ['demo', 'demo-trip', 'itinerary', 'live', 'active', 'custom-intent'].includes(tripId);

      if (config.DEMO_MODE && (hasQueryParams || isDynamicTripId)) {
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
          // Validated by PlanItineraryRequestSchema in planItinerary; an unknown mode is rejected there.
          mode: (q.mode as PlanItineraryInput['mode'] | undefined) || 'EV',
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

      throw new NotFoundError('Trip itinerary');
    } catch (err) {
      next(err);
    }
  }
}

export const tripController = new TripController();

