import { Request, Response, NextFunction } from 'express';
import { AssistantQueryRequestSchema, ApiResponse } from '@safarai/types';
import { z } from 'zod';
import { copilotService } from '../services/copilot.service.js';

/** A query-string number: a non-empty string that parses (an empty string is not 0). */
const queryNumber = (min: number, max: number) => z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(max));

const corridorContextQuerySchema = z.object({
  lat: queryNumber(-90, 90),
  lng: queryNumber(-180, 180),
  mode: z.enum(['EV', 'PETROL']).optional(),
  soc: queryNumber(0, 100).optional(),
});

export class CopilotController {
  /**
   * Process in-cabin AI assistant query.
   * POST /api/v1/copilot/query
   */
  async processQuery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.setHeader('Cache-Control', 'private, no-store');
      const validated = AssistantQueryRequestSchema.parse(req.body);
      const result = await copilotService.processQuery(validated, req.user?.sub);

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
      // R1-E: validated at runtime, not cast; an out-of-range or unparsable value is 400.
      const parsed = corridorContextQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'lat and lng query parameters are required' },
        });
        return;
      }
      const { lat, lng, mode, soc } = parsed.data;

      const context = await copilotService.getCorridorContext({ latitude: lat, longitude: lng }, mode, soc);
      res.status(200).json({ success: true, data: context });
    } catch (err) {
      next(err);
    }
  }
}

export const copilotController = new CopilotController();
