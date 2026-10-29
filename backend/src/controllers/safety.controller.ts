import { Request, Response, NextFunction } from 'express';
import { CorridorSafetyQuerySchema, ApiResponse, CorridorSafetyReportDto } from '@safarai/types';
import { safetyService } from '../services/safety.service.js';
import { ServiceUnavailableError } from '../middleware/error.middleware.js';
import { SAFETY_UNAVAILABLE_MESSAGE, corridorSeedSourcesEnabled } from '../domain/corridor-sources.js';

export class SafetyController {
  public async getCorridorSafetyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = CorridorSafetyQuerySchema.parse(req.query);
      // R1-G4 (D1): no verified safety source exists; seed records are served only in explicit demo mode.
      if (!corridorSeedSourcesEnabled()) {
        throw new ServiceUnavailableError('SAFETY_SOURCE_UNAVAILABLE', SAFETY_UNAVAILABLE_MESSAGE);
      }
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
