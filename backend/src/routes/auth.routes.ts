import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rateLimiters } from '../middleware/rate-limit.middleware.js';
import { config } from '../config/index.js';
import { ForbiddenError } from '../middleware/error.middleware.js';

const router = Router();

// CORS controls response visibility. This check also rejects browser-originated writes before they can change a session.
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.get('Origin');
  if (req.method !== 'GET' && req.method !== 'HEAD' && origin && origin !== config.CORS_ORIGIN) {
    next(new ForbiddenError('This request origin is not allowed.'));
    return;
  }
  next();
});

// Per-IP budgets (R1-D): account creation, password guessing and refresh.
router.post('/register', rateLimiters.register, (req, res, next) => authController.register(req, res, next));
router.post('/login', rateLimiters.login, (req, res, next) => authController.login(req, res, next));
router.post('/refresh', rateLimiters.refresh, (req, res, next) => authController.refresh(req, res, next));
router.post('/logout', (req, res, next) => authController.logout(req, res, next));
router.get('/me', authenticate, (req, res, next) => authController.getMe(req, res, next));
router.patch('/me', authenticate, (req, res, next) => authController.updateMe(req, res, next));
router.get('/me/privacy', authenticate, (req, res, next) => authController.getPrivacy(req, res, next));
router.post('/me/privacy/deletion', authenticate, (req, res, next) => authController.requestDeletion(req, res, next));

export const authRoutes: Router = router;
