import { Router } from 'express';
import { routeController } from '../controllers/route.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Route planning is open to authenticated users and simulation guests
router.post('/plan', optionalAuthenticate, (req, res, next) =>
  routeController.planRoute(req, res, next)
);

// Canonical route calculation (routing boundary only: no energy, charging or elevation)
router.post('/calculate', optionalAuthenticate, (req, res, next) =>
  routeController.calculateRoute(req, res, next)
);

export const routeRoutes: Router = router;
