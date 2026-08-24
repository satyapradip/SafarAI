import { Router } from 'express';
import { batteryController } from '../controllers/battery.controller.js';
import { authenticate, requireRole, optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Driver Routes
router.get('/my', authenticate, (req, res, next) => batteryController.getPrimaryVehicleHealth(req, res, next));
router.get('/vehicle/:vehicleId', optionalAuthenticate, (req, res, next) => batteryController.getVehicleHealth(req, res, next));
router.post('/vehicle/:vehicleId/logs', authenticate, (req, res, next) => batteryController.ingestLog(req, res, next));

// Fleet Manager Route
router.get('/fleet/:fleetId', authenticate, requireRole(['FLEET_MANAGER']), (req, res, next) => batteryController.getFleetMatrix(req, res, next));

export const batteryRoutes: Router = router;
