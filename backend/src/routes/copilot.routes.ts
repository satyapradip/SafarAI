import { Router } from 'express';
import { copilotController } from '../controllers/copilot.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Rate limits (R1-D): per verified user, or per IP for a guest. Access rules are unchanged.
router.post('/query', optionalAuthenticate, rateLimiters.copilot, (req, res, next) =>
  copilotController.processQuery(req, res, next)
);

router.get('/context', optionalAuthenticate, rateLimiters.corridorLookup, (req, res, next) =>
  copilotController.getContext(req, res, next)
);

export const copilotRoutes: Router = router;
