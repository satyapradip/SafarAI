import { Router } from 'express';
import { tripController } from '../controllers/trip.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.post('/', authenticate, (req, res, next) => tripController.createTrip(req, res, next));
router.get('/', authenticate, (req, res, next) => tripController.getTrips(req, res, next));

export const tripRoutes: Router = router;
