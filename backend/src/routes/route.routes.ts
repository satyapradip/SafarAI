import { Router } from 'express';
import { routeController } from '../controllers/route.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

import { tripEstimateSchema } from '@safarai/types';
import { roughRoadDistanceKm, estimateRouteCost } from '../services/trip-estimates.js';
const router = Router();

router.post('/estimate', optionalAuthenticate, rateLimiters.corridorLookup, (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const input = tripEstimateSchema.parse(req.body);
    const data =
      input.kind === 'preview'
        ? { roughDistanceKm: roughRoadDistanceKm(input.origin, input.destination) }
        : estimateRouteCost(input.mode, input.km, input.efficiency, input.price);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// Route planning is open to authenticated users and simulation guests
router.post('/plan', optionalAuthenticate, rateLimiters.planning, (req, res, next) =>
  routeController.planRoute(req, res, next)
);

// Canonical route calculation (routing boundary only: no energy, charging or elevation)
router.post('/calculate', optionalAuthenticate, rateLimiters.planning, (req, res, next) =>
  routeController.calculateRoute(req, res, next)
);

export const routeRoutes: Router = router;
