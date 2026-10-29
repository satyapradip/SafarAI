import { Request, Response, NextFunction } from 'express';
import { CorridorPlacesQuerySchema, ApiResponse, CorridorPlaceDto } from '@safarai/types';
import { placesService } from '../services/places.service.js';
import { ServiceUnavailableError } from '../middleware/error.middleware.js';
import { PLACES_UNAVAILABLE_MESSAGE, corridorSeedSourcesEnabled } from '../domain/corridor-sources.js';

export class PlacesController {
  public async getCorridorPlaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // An unsupported `hasEvCharger` filter fails validation (400), never silently ignored (DEC-053).
      const validated = CorridorPlacesQuerySchema.parse(req.query);
      // R1-G4 (D1): no verified places source exists; seed records are served only in explicit demo mode.
      if (!corridorSeedSourcesEnabled()) {
        throw new ServiceUnavailableError('PLACES_PROVIDER_UNAVAILABLE', PLACES_UNAVAILABLE_MESSAGE);
      }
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
