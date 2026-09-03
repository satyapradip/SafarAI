import { Request, Response, NextFunction } from 'express';
import { batteryService } from '../services/battery.service.js';
import { batteryLogIngestSchema } from '@safarai/types';
import { UnauthorizedError } from '../middleware/error.middleware.js';

export class BatteryController {
  public async getVehicleHealth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { vehicleId } = req.params;
      const result = await batteryService.getVehicleBatteryHealth(vehicleId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  public async getPrimaryVehicleHealth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const userId = req.user.sub;
      const result = await batteryService.getPrimaryVehicleHealth(userId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  public async ingestLog(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { vehicleId } = req.params;
      const body = batteryLogIngestSchema.parse(req.body);
      const result = await batteryService.ingestBatteryLog(vehicleId, body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  public async getFleetMatrix(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { fleetId } = req.params;
      const result = await batteryService.getFleetBatteryMatrix(fleetId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const batteryController = new BatteryController();
