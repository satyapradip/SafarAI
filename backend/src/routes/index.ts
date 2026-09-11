import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { healthRoutes } from './health.routes.js';
import { routeRoutes } from './route.routes.js';
import { vehicleRoutes } from './vehicle.routes.js';
import { tripRoutes } from './trip.routes.js';
import { stationRoutes } from './station.routes.js';
import { batteryRoutes } from './battery.routes.js';
import { placesRoutes } from './places.routes.js';
import { safetyRoutes } from './safety.routes.js';
import { itineraryRoutes } from './itinerary.routes.js';
import { sosRoutes } from './sos.routes.js';
import { copilotRoutes } from './copilot.routes.js';
import { expenseRoutes } from './expense.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/health', healthRoutes);
router.use('/routes', routeRoutes);
router.use('/vehicles', vehicleRoutes);
router.use('/trips', tripRoutes);
router.use('/stations', stationRoutes);
router.use('/battery', batteryRoutes);
router.use('/places', placesRoutes);
router.use('/safety', safetyRoutes);
router.use('/itinerary', itineraryRoutes);
router.use('/sos', sosRoutes);
router.use('/copilot', copilotRoutes);
router.use('/trips', expenseRoutes); // Expense endpoints under /api/v1/trips/:tripId/expenses

export const apiRoutes: Router = router;
