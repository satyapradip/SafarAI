import { Router } from 'express';
import { tripController } from '../controllers/trip.controller.js';
import { carbonAnalyticsController } from '../controllers/carbon-analytics.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Phase 2: Dual-Mode Trip Intent Wizard Sessions (guests supported; a signed-in user's session is theirs only)
router.post('/intent', optionalAuthenticate, (req, res, next) => tripController.saveTripIntent(req, res, next));
router.get('/intent/:sessionId', optionalAuthenticate, (req, res, next) => tripController.getTripIntent(req, res, next));

// Phase 6: Post-Trip Memory & Carbon Analytics Endpoints: the trip's owner only (R1-B).
router.post('/:tripId/complete', authenticate, (req, res, next) =>
  carbonAnalyticsController.completeTrip(req, res, next)
);
router.get('/:tripId/summary', authenticate, (req, res, next) =>
  carbonAnalyticsController.getPostTripSummary(req, res, next)
);

// Specific Trip / Live Itinerary by ID. Guest intent sessions stay readable by their session id; a
// signed-in user's session only by that user (R1-B).
// An intent session's itinerary is planned (routing, weather, LLM) on a cache miss: itinerary budget.
router.get('/:tripId', optionalAuthenticate, rateLimiters.itinerary, (req, res, next) =>
  tripController.getTripById(req, res, next)
);

// Historical / Completed Trips
router.post('/', authenticate, (req, res, next) => tripController.createTrip(req, res, next));
router.get('/', authenticate, (req, res, next) => tripController.getTrips(req, res, next));

export const tripRoutes: Router = router;
