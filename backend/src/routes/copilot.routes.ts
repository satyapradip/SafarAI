import { Router } from 'express';
import { copilotController } from '../controllers/copilot.controller.js';
import { ownedTravelRecord } from '../services/travel-assistant.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Rate limits (R1-D): per verified user, or per IP for a guest. Access rules are unchanged.
router.post('/query', optionalAuthenticate, rateLimiters.copilot, (req, res, next) =>
  copilotController.processQuery(req, res, next)
);

router.get('/trips/:id', authenticate, rateLimiters.corridorLookup, async (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!req.user || !/^(?:intent_)?[a-f0-9-]{36}$/i.test(req.params.id)) {
      res.sendStatus(404);
      return;
    }
    const {label} = await ownedTravelRecord(req.params.id, req.user.sub);
    res.json({success:true, data:{label}});
  } catch (error) {
    next(error);
  }
});

router.get('/context', optionalAuthenticate, rateLimiters.corridorLookup, (req, res, next) =>
  copilotController.getContext(req, res, next)
);

export const copilotRoutes: Router = router;
