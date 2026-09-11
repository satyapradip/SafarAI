import { Router } from 'express';
import { copilotController } from '../controllers/copilot.controller.js';

const router = Router();

router.post('/query', (req, res, next) =>
  copilotController.processQuery(req, res, next)
);

router.get('/context', (req, res, next) =>
  copilotController.getContext(req, res, next)
);

export const copilotRoutes: Router = router;
