import { Request, Response, NextFunction } from 'express';
import { routePlanRequestSchema, routeRequestSchema, ApiResponse, RoutePlanResponse } from '@safarai/types';
import { routeService } from '../services/route.service.js';
import { routeOutcomeError, routingService, type RoutingOutcome } from '../services/routing.service.js';

export class RouteController {
  public async planRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = routePlanRequestSchema.parse(req.body);
      const plan = await routeService.planRoute(validated, req.user);

      const response: ApiResponse<RoutePlanResponse> = {
        success: true,
        data: plan,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * `POST /routes/calculate` (ARCHITECTURE §22): the canonical routing outcome. READY → 200 with the
   * route section; FAILED/UNAVAILABLE → the canonical error code and status, with the same section and
   * the provider attempts in `error.details`.
   */
  public async calculateRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const request = routeRequestSchema.parse(req.body);
      const outcome = await routingService.calculate({
        origin: { latitude: request.origin.latitude, longitude: request.origin.longitude },
        destination: { latitude: request.destination.latitude, longitude: request.destination.longitude },
        profile: request.profile ?? null,
      });
      if (outcome.route.status !== 'READY') {
        throw routeOutcomeError(outcome.route, outcome.attempts);
      }
      const {distanceMeters,durationSeconds}=outcome.route.data;
      const totals={distanceKm:Math.round(distanceMeters/10)/100,durationMinutes:Math.round(durationSeconds/60)};
      const response: ApiResponse<RoutingOutcome & {totals:typeof totals}> = { success: true, data: {...outcome,totals} };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const routeController = new RouteController();
