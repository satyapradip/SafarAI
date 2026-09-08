import { Router } from 'express';
import { safetyController } from '../controllers/safety.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Safety radar is open to all travelers & co-pilots
router.get('/corridor', optionalAuthenticate, (req, res, next) =>
  safetyController.getCorridorSafetyReport(req, res, next)
);

export const safetyRoutes: Router = router;
