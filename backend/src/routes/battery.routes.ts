import { Router } from 'express';
import { batteryController } from '../controllers/battery.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

// Driver Routes: every read or write is for a vehicle the caller may access (R1).
router.get('/my', authenticate, (req, res, next) => batteryController.getPrimaryVehicleHealth(req, res, next));
router.get('/vehicle/:vehicleId', authenticate, (req, res, next) => batteryController.getVehicleHealth(req, res, next));
router.post('/vehicle/:vehicleId/logs', authenticate, (req, res, next) => batteryController.ingestLog(req, res, next));

// Fleet Manager Route: only the manager's own fleet (checked in the service).
router.get('/fleet/:fleetId', authenticate, requireRole(['FLEET_MANAGER']), (req, res, next) => batteryController.getFleetMatrix(req, res, next));

export const batteryRoutes: Router = router;
