import { Router } from 'express';
import { vehicleController } from '../controllers/vehicle.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

// A guest gets an empty list; a signed-in user gets only the vehicles they may access (R1).
router.get('/', optionalAuthenticate, (req, res, next) => vehicleController.getVehicles(req, res, next));
// Another user's vehicle answers 404 like a missing one (R1).
router.get('/:id', authenticate, (req, res, next) => vehicleController.getVehicleById(req, res, next));
router.post('/', authenticate, (req, res, next) => vehicleController.createVehicle(req, res, next));
router.patch('/:id', authenticate, (req, res, next) => vehicleController.updateVehicle(req, res, next));
router.delete('/:id', authenticate, (req, res, next) => vehicleController.deleteVehicle(req, res, next));

export const vehicleRoutes: Router = router;
