import { Router } from 'express';
import { itineraryController } from '../controllers/itinerary.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Multi-day AI planning endpoint (supports guest sessions and authenticated users)
router.post('/plan', optionalAuthenticate, (req, res, next) =>
  itineraryController.planItinerary(req, res, next)
);

// Corridor 5-day weather forecast endpoint
router.get('/weather', optionalAuthenticate, (req, res, next) =>
  itineraryController.getCorridorWeather(req, res, next)
);

export const itineraryRoutes: Router = router;
