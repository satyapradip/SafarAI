import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '@safarai/types';
import { vehicleService } from '../services/vehicle.service.js';
import { UnauthorizedError } from '../middleware/error.middleware.js';

export class VehicleController {
  public async getVehicles(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const vehicles = await vehicleService.getVehiclesForUser(req.user);

      const response: ApiResponse<typeof vehicles> = {
        success: true,
        data: vehicles,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /** GET /vehicles/:id — the owner, or the manager of the vehicle's fleet (R1). */
  public async getVehicleById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const vehicle = await vehicleService.getAccessibleVehicle(req.params.id, req.user, 'READ');

      const response: ApiResponse<typeof vehicle> = {
        success: true,
        data: vehicle,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const vehicleController = new VehicleController();
