import { Request, Response, NextFunction } from 'express';
import { AssistantQueryRequestSchema, ApiResponse } from '@safarai/types';
import { copilotService } from '../services/copilot.service.js';

export class CopilotController {
  /**
   * Process in-cabin AI assistant query.
   * POST /api/v1/copilot/query
   */
  async processQuery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = AssistantQueryRequestSchema.parse(req.body);
      const result = await copilotService.processQuery(validated);

      const response: ApiResponse<typeof result> = {
        success: true,
        data: result,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get corridor context summary for HUD display.
   * GET /api/v1/copilot/context?lat=...&lng=...&mode=...&soc=...
   */
  async getContext(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      const mode = (req.query.mode as 'EV' | 'PETROL') || 'EV';
      const soc = req.query.soc ? Number(req.query.soc) : undefined;

      if (isNaN(lat) || isNaN(lng)) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'lat and lng query parameters are required' },
        });
        return;
      }

      const context = await copilotService.getCorridorContext({ latitude: lat, longitude: lng }, mode, soc);
      res.status(200).json({ success: true, data: context });
    } catch (err) {
      next(err);
    }
  }
}

export const copilotController = new CopilotController();
