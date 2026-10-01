import { Request, Response, NextFunction } from 'express';
import { CompleteTripSchema, ApiResponse, PostTripSummaryDto } from '@safarai/types';
import { carbonAnalyticsService } from '../services/carbon-analytics.service.js';
import { BadRequestError } from '../middleware/error.middleware.js';

export class CarbonAnalyticsController {
  /**
   * Finalizes a trip and calculates post-trip ESG carbon metrics and financial savings.
   * POST /api/v1/trips/:tripId/complete
   */
  public async completeTrip(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tripId = req.params.tripId;
      const parseResult = CompleteTripSchema.safeParse({
        ...req.body,
        tripId,
      });

      if (!parseResult.success) {
        throw new BadRequestError('Invalid trip completion payload', parseResult.error.format());
      }

      const userId = req.user?.sub ?? null;
      const summary = await carbonAnalyticsService.completeTrip(userId, parseResult.data);

      const response: ApiResponse<PostTripSummaryDto> = {
        success: true,
        data: summary,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieves the post-trip ESG and financial summary for a trip.
   * GET /api/v1/trips/:tripId/summary
   */
  public async getPostTripSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { tripId } = req.params;
      const distanceKm = req.query.distanceKm ? Number(req.query.distanceKm) : undefined;
      const durationMinutes = req.query.durationMinutes ? Number(req.query.durationMinutes) : undefined;
      const energyUsedKwh = req.query.energyUsedKwh ? Number(req.query.energyUsedKwh) : undefined;
      const vehicleMode = (req.query.vehicleMode as 'EV' | 'PETROL') || undefined;
      const originName = (req.query.originName as string) || undefined;
      const destinationName = (req.query.destName as string) || (req.query.destinationName as string) || undefined;

      const summary = await carbonAnalyticsService.getPostTripSummary(tripId, {
        distanceKm,
        durationMinutes,
        energyUsedKwh,
        vehicleMode,
        originName,
        destinationName,
      });

      const response: ApiResponse<PostTripSummaryDto> = {
        success: true,
        data: summary,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const carbonAnalyticsController = new CarbonAnalyticsController();
