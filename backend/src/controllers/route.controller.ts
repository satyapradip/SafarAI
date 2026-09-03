import { Request, Response, NextFunction } from 'express';
import { routePlanRequestSchema, ApiResponse, RoutePlanResponse } from '@safarai/types';
import { routeService } from '../services/route.service.js';

export class RouteController {
  public async planRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = routePlanRequestSchema.parse(req.body);
      const plan = await routeService.planRoute(validated);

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
