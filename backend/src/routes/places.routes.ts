import { Router } from 'express';
import { placesController } from '../controllers/places.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Corridor discovery is open to travelers and guests
router.get('/corridor', optionalAuthenticate, (req, res, next) =>
  placesController.getCorridorPlaces(req, res, next)
);

export const placesRoutes: Router = router;
