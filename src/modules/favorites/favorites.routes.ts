import { Router } from 'express';
import type { AuthMiddleware } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createFavoritesController } from './favorites.controller.js';
import { AddFavoriteBodySchema } from './favorites.schemas.js';
import type { FavoritesService } from './favorites.service.js';

export function createFavoritesRouter(
  service: FavoritesService,
  auth: AuthMiddleware,
): Router {
  const router = Router();
  const controller = createFavoritesController(service);

  router.post(
    '/favorites-biodata',
    auth.verifyToken,
    validateBody(AddFavoriteBodySchema),
    controller.addFavorite,
  );
  router.get('/favorites-biodata', auth.verifyToken, controller.listFavorites);
  router.delete(
    '/favorites-biodata/:id',
    auth.verifyToken,
    controller.deleteFavorite,
  );

  return router;
}
