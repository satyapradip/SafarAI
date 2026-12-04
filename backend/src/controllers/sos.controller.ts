import { Request, Response, NextFunction } from 'express';
import { SosEmergencyRequestSchema, ApiResponse } from '@safarai/types';
import { sosService } from '../services/sos.service.js';
import { NotFoundError, UnauthorizedError } from '../middleware/error.middleware.js';

export class SosController {
  /**
   * Record an SOS incident for the signed-in traveler. Dispatch stays NOT_CONNECTED.
   * POST /api/v1/sos
   */
  async triggerSos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const validated = SosEmergencyRequestSchema.parse(req.body);
      const incident = await sosService.createSosIncident(req.user.sub, validated);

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
   * Get one of the caller's own SOS incidents by ID; any other answers 404 (R1-C).
   * GET /api/v1/sos/:id
   */
  async getIncident(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const incident = await sosService.getIncident(req.params.id, req.user.sub);
      if (!incident) {
        throw new NotFoundError('SOS incident');
      }
      res.status(200).json({ success: true, data: incident });
    } catch (err) {
      next(err);
    }
  }
}

export const sosController = new SosController();
