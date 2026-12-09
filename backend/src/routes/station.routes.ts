import { Router } from 'express';
import { stationController } from '../controllers/station.controller.js';
import { authenticate, requireRole, optionalAuthenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Public / Discovery Routes
router.get('/', optionalAuthenticate, (req, res, next) => stationController.getStations(req, res, next));
router.get('/bookings/my', (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
}, authenticate, (req, res, next) => stationController.getUserBookings(req, res, next));
router.get('/admin/mine', authenticate, requireRole(['STATION_ADMIN']), (req, res, next) => stationController.getAdminStations(req, res, next));

router.get('/:id', optionalAuthenticate, (req, res, next) => stationController.getStationById(req, res, next));
router.get('/:id/slots', optionalAuthenticate, (req, res, next) => stationController.getStationSlots(req, res, next));

// Slot Booking Actions
router.post('/:id/book', authenticate, (req, res, next) => stationController.bookStationSlot(req, res, next));
router.delete('/bookings/:id', authenticate, (req, res, next) => stationController.cancelBooking(req, res, next));

// Station Admin (CPO) Actions
router.post('/', authenticate, requireRole(['STATION_ADMIN']), (req, res, next) => stationController.createStation(req, res, next));
router.put('/:id', authenticate, requireRole(['STATION_ADMIN']), (req, res, next) => stationController.updateStation(req, res, next));
router.patch('/:id/status', authenticate, requireRole(['STATION_ADMIN']), (req, res, next) => stationController.updateStationStatus(req, res, next));

export const stationRoutes: Router = router;
