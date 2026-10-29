import { Router } from 'express';
import { routeController } from '../controllers/route.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Route planning is open to authenticated users and simulation guests
router.post('/plan', optionalAuthenticate, rateLimiters.planning, (req, res, next) =>
  routeController.planRoute(req, res, next)
);

// Canonical route calculation (routing boundary only: no energy, charging or elevation)
router.post('/calculate', optionalAuthenticate, rateLimiters.planning, (req, res, next) =>
  routeController.calculateRoute(req, res, next)
);

export const routeRoutes: Router = router;
