import { Request, Response, NextFunction } from 'express';
import { ApiResponse, createVehicleSchema, updateVehicleSchema } from '@safarai/types';
import { vehicleService } from '../services/vehicle.service.js';
import { UnauthorizedError } from '../middleware/error.middleware.js';

export class VehicleController {
  async createVehicle(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const vehicle = await vehicleService.createVehicle(req.user, createVehicleSchema.parse(req.body));
      res.status(201).json({ success: true, data: vehicle });
    } catch (error) {
      next(error);
    }
  }

  async updateVehicle(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      const vehicle = await vehicleService.updateVehicle(req.user, req.params.id, updateVehicleSchema.parse(req.body));
      res.json({ success: true, data: vehicle });
    } catch (error) {
      next(error);
    }
  }

  async deleteVehicle(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new UnauthorizedError();
      await vehicleService.deleteVehicle(req.user, req.params.id);
      res.json({ success: true, data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  }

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
