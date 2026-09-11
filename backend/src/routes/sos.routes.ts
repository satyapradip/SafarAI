import { Router } from 'express';
import { sosController } from '../controllers/sos.controller.js';

const router = Router();

router.post('/', (req, res, next) =>
  sosController.triggerSos(req, res, next)
);

router.get('/helplines', (req, res, next) =>
  sosController.getHelplines(req, res, next)
);

router.get('/:id', (req, res, next) =>
  sosController.getIncident(req, res, next)
);

export const sosRoutes: Router = router;
