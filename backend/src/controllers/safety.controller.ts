import { Request, Response, NextFunction } from 'express';
import { CorridorSafetyQuerySchema, ApiResponse, CorridorSafetyReportDto } from '@safarai/types';
import { safetyService } from '../services/safety.service.js';

export class SafetyController {
  public async getCorridorSafetyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = CorridorSafetyQuerySchema.parse(req.query);
      const report = safetyService.getCorridorSafetyReport(validated);

      const response: ApiResponse<CorridorSafetyReportDto> = {
        success: true,
        data: report,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const safetyController = new SafetyController();
