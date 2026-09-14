import { Router } from 'express';
import { vehicleController } from '../controllers/vehicle.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', optionalAuthenticate, (req, res, next) => vehicleController.getVehicles(req, res, next));
router.get('/:id', optionalAuthenticate, (req, res, next) => vehicleController.getVehicleById(req, res, next));

export const vehicleRoutes: Router = router;
