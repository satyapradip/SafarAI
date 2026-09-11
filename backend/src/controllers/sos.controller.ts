import { Request, Response, NextFunction } from 'express';
import { SosEmergencyRequestSchema, ApiResponse } from '@safarai/types';
import { sosService } from '../services/sos.service.js';

export class SosController {
  /**
   * Trigger emergency SOS dispatch.
   * POST /api/v1/sos
   */
  async triggerSos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = SosEmergencyRequestSchema.parse(req.body);
      const incident = await sosService.createSosIncident(validated);

      const response: ApiResponse<typeof incident> = {
        success: true,
        data: incident,
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Get 24/7 emergency helplines.
   * GET /api/v1/sos/helplines
   */
  async getHelplines(_req: Request, res: Response, _next: NextFunction): Promise<void> {
    const helplines = sosService.getHelplines();
    res.status(200).json({ success: true, data: helplines });
  }

  /**
   * Get SOS incident by ID.
   * GET /api/v1/sos/:id
   */
  async getIncident(req: Request, res: Response, _next: NextFunction): Promise<void> {
    const incident = sosService.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'SOS incident not found' } });
      return;
    }
    res.status(200).json({ success: true, data: incident });
  }
}

export const sosController = new SosController();
