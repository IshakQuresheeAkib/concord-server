import type { Request, Response } from 'express';
import { getAuthenticatedEmail } from '../../middleware/auth.js';
import { parseSchema } from '../../middleware/validate.js';
import {
  FavoriteIdParamSchema,
  FavoritesQuerySchema,
  type AddFavoriteDto,
} from './favorites.schemas.js';
import type { FavoritesService } from './favorites.service.js';

export function createFavoritesController(service: FavoritesService) {
  return {
    addFavorite: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const dto = req.body as AddFavoriteDto;
      const result = await service.addFavorite(dto, requesterEmail);
      res.status(200).json(result);
    },

    listFavorites: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const { email } = parseSchema(FavoritesQuerySchema, req.query);
      const favorites = await service.listFavorites(email, requesterEmail);
      res.status(200).json(favorites);
    },

    deleteFavorite: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const { id } = parseSchema(FavoriteIdParamSchema, req.params);
      const result = await service.deleteFavorite(id, requesterEmail);
      res.status(200).json(result);
    },
  };
}
