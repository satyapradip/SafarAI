import { Router } from 'express';
import { placesController } from '../controllers/places.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

import { geocode, noStore } from '../controllers/discovery.controller.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();
router.post('/search', noStore, optionalAuthenticate, rateLimiters.corridorLookup, geocode);

// Corridor discovery is open to travelers and guests
router.get('/corridor', optionalAuthenticate, (req, res, next) =>
  placesController.getCorridorPlaces(req, res, next)
);

export const placesRoutes: Router = router;
