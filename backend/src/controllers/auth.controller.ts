import { Request, Response, NextFunction } from 'express';
import {
  registerRequestSchema,
  loginRequestSchema,
  ApiResponse,
  AuthResponse,
  UserDto,
  updateProfileSchema,
} from '@safarai/types';
import { authService } from '../services/auth.service.js';
import { config } from '../config/index.js';
import { UnauthorizedError } from '../middleware/error.middleware.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = registerRequestSchema.parse(req.body);
      const { auth, refreshToken } = await authService.register(validated);

      res.cookie('safarai_refresh', refreshToken, COOKIE_OPTIONS);

      const response: ApiResponse<AuthResponse> = {
        success: true,
        data: auth,
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = loginRequestSchema.parse(req.body);
      const { auth, refreshToken } = await authService.login(validated);

      res.cookie('safarai_refresh', refreshToken, COOKIE_OPTIONS);

      const response: ApiResponse<AuthResponse> = {
        success: true,
        data: auth,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.cookies?.safarai_refresh;
      if (!refreshToken) {
        throw new UnauthorizedError('No refresh token cookie provided');
      }

      const { auth, newRefreshToken } = await authService.refresh(refreshToken);

      res.cookie('safarai_refresh', newRefreshToken, COOKIE_OPTIONS);

      const response: ApiResponse<AuthResponse> = {
        success: true,
        data: auth,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.cookies?.safarai_refresh;
      await authService.logout(refreshToken);

      res.clearCookie('safarai_refresh', {
        ...COOKIE_OPTIONS,
        maxAge: 0,
      });

      const response: ApiResponse<{ message: string }> = {
        success: true,
        data: { message: 'Logged out successfully' },
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const user = await authService.getMe(req.user.sub);
      const response: ApiResponse<UserDto> = {
        success: true,
        data: user,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  async updateMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const user = await authService.updateMe(req.user.sub, updateProfileSchema.parse(req.body));
      res.json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  async getPrivacy(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const data = await authService.getAccountPrivacy(req.user.sub);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async requestDeletion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const data = await authService.requestDataDeletion(req.user.sub);
      res.status(202).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
