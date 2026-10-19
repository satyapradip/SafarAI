import { Request, Response, NextFunction } from 'express';
import { CorridorPlacesQuerySchema, ApiResponse, CorridorPlaceDto } from '@safarai/types';
import { placesService } from '../services/places.service.js';

export class PlacesController {
  public async getCorridorPlaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // An unsupported `hasEvCharger` filter fails validation (400), never silently ignored (DEC-053).
      const validated = CorridorPlacesQuerySchema.parse(req.query);
      const places = placesService.findCorridorPlaces(validated);

      const response: ApiResponse<CorridorPlaceDto[]> = {
        success: true,
        data: places,
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
}

export const placesController = new PlacesController();
