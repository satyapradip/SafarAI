import { Router } from 'express';
import { itineraryController } from '../controllers/itinerary.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Multi-day AI planning endpoint (supports guest sessions and authenticated users)
router.post('/plan', optionalAuthenticate, rateLimiters.itinerary, (req, res, next) =>
  itineraryController.planItinerary(req, res, next)
);

// Corridor 5-day weather forecast endpoint
router.get('/weather', optionalAuthenticate, rateLimiters.corridorLookup, (req, res, next) =>
  itineraryController.getCorridorWeather(req, res, next)
);

export const itineraryRoutes: Router = router;
