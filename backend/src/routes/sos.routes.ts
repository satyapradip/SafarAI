import { Router } from 'express';
import { sosController } from '../controllers/sos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Recording an incident and reading it are private to the signed-in traveler (R1-C). Recording an incident
// is not dispatch: no provider is connected.
router.post('/', authenticate, rateLimiters.sos, (req, res, next) =>
  sosController.triggerSos(req, res, next)
);

// Public: national helpline numbers, needed most by someone who is not signed in.
router.get('/helplines', (req, res, next) =>
  sosController.getHelplines(req, res, next)
);

router.get('/:id', authenticate, (req, res, next) =>
  sosController.getIncident(req, res, next)
);

export const sosRoutes: Router = router;
