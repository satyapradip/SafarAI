import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';

const router = Router();

// Per-IP budgets (R1-D): account creation, password guessing and refresh.
router.post('/register', rateLimiters.register, (req, res, next) => authController.register(req, res, next));
router.post('/login', rateLimiters.login, (req, res, next) => authController.login(req, res, next));
router.post('/refresh', rateLimiters.refresh, (req, res, next) => authController.refresh(req, res, next));
router.post('/logout', (req, res, next) => authController.logout(req, res, next));
router.get('/me', authenticate, (req, res, next) => authController.getMe(req, res, next));
router.patch('/me', authenticate, (req, res, next) => authController.updateMe(req, res, next));

export const authRoutes: Router = router;
