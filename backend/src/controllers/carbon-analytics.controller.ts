import { Request, Response, NextFunction } from 'express';
import { CompleteTripSchema, PostTripSummaryQuerySchema, ApiResponse, PostTripSummaryDto } from '@safarai/types';
import { carbonAnalyticsService } from '../services/carbon-analytics.service.js';
import { BadRequestError, UnauthorizedError } from '../middleware/error.middleware.js';

export class CarbonAnalyticsController {
  /**
   * Finalizes a trip and calculates post-trip ESG carbon metrics and financial savings.
   * POST /api/v1/trips/:tripId/complete — the trip's owner only (R1-B).
   */
  public async completeTrip(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const tripId = req.params.tripId;
      const parseResult = CompleteTripSchema.safeParse({
        ...req.body,
        tripId,
      });

      if (!parseResult.success) {
        throw new BadRequestError('Invalid trip completion payload', parseResult.error.format());
      }

      const summary = await carbonAnalyticsService.completeTrip(req.user.sub, parseResult.data);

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
   * GET /api/v1/trips/:tripId/summary — the trip's owner only (R1-B).
   */
  public async getPostTripSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const { tripId } = req.params;
      // R1-E: validated at runtime; an unparsable number is 400, never NaN.
      const query = PostTripSummaryQuerySchema.parse(req.query);
      const { distanceKm, durationMinutes, energyUsedKwh, vehicleMode, originName } = query;
      const destinationName = query.destName ?? query.destinationName;

      const summary = await carbonAnalyticsService.getOwnedPostTripSummary(req.user.sub, tripId, {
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
