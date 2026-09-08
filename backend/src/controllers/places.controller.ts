import { Request, Response, NextFunction } from 'express';
import { CorridorPlacesQuerySchema, ApiResponse, HighwayPlaceDto } from '@safarai/types';
import { placesService } from '../services/places.service.js';

export class PlacesController {
  public async getCorridorPlaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = CorridorPlacesQuerySchema.parse(req.query);
      const places = placesService.findCorridorPlaces(validated);

      const response: ApiResponse<HighwayPlaceDto[]> = {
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
