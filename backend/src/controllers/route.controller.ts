import { Request, Response, NextFunction } from 'express';
import { routePlanRequestSchema, ApiResponse, RoutePlanResponse } from '@safarai/types';
import { routeService } from '../services/route.service.js';
import { BadRequestError } from '../middleware/error.middleware.js';

export class RouteController {
  public async planRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parseResult = routePlanRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError('Invalid route plan request parameters', parseResult.error.format());
      }

      const plan = await routeService.planRoute(parseResult.data);

      const response: ApiResponse<RoutePlanResponse> = {
        success: true,
        data: plan,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const routeController = new RouteController();
