import { Router } from 'express';
import { tripController } from '../controllers/trip.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Phase 2: Dual-Mode Trip Intent Wizard Sessions
router.post('/intent', optionalAuthenticate, (req, res, next) => tripController.saveTripIntent(req, res, next));
router.get('/intent/:sessionId', optionalAuthenticate, (req, res, next) => tripController.getTripIntent(req, res, next));

// Historical / Completed Trips
router.post('/', authenticate, (req, res, next) => tripController.createTrip(req, res, next));
router.get('/', authenticate, (req, res, next) => tripController.getTrips(req, res, next));

export const tripRoutes: Router = router;
