import { Router } from 'express';
import { routeController } from '../controllers/route.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Route planning is open to authenticated users and simulation guests
router.post('/plan', optionalAuthenticate, (req, res, next) =>
  routeController.planRoute(req, res, next)
);

export const routeRoutes: Router = router;
