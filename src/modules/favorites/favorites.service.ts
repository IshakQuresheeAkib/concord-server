import { AppError } from '../../middleware/error-handler.js';
import {
  isDuplicateKeyError,
  isStrictObjectId,
} from '../../shared/mongo-errors.js';
import type {
  DeleteResult,
  FavoriteDocument,
  InsertResult,
} from '../../shared/types.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { FavoritesRepository } from './favorites.repository.js';
import type { AddFavoriteDto } from './favorites.schemas.js';

export interface DuplicateFavoriteResult {
  message: 'Exist';
  status: 403;
}

/**
 * Enforces duplicate-preservation semantics and ownership on favorite operations.
 */
export function createFavoritesService(
  favoritesRepo: FavoritesRepository,
  usersRepo: UsersRepository,
) {
  return {
    async addFavorite(
      dto: AddFavoriteDto,
      requesterEmail: string,
    ): Promise<InsertResult | DuplicateFavoriteResult> {
      if (dto.userEmail !== requesterEmail) {
        throw new AppError('Forbidden access', 403, 'FORBIDDEN');
      }

      const existing = await favoritesRepo.findDuplicate(
        dto.BiodataId,
        dto.userEmail,
      );
      if (existing) {
        // Legacy frontend BiodataDetails.jsx checks res.data.status === 403 on HTTP 200.
        return { message: 'Exist', status: 403 };
      }

      try {
        return await favoritesRepo.insertFavorite(dto);
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          return { message: 'Exist', status: 403 };
        }
        throw err;
      }
    },

    async listFavorites(
      targetEmail: string | undefined,
      requesterEmail: string,
    ): Promise<FavoriteDocument[]> {
      const email =
        targetEmail && targetEmail !== 'undefined' && targetEmail !== 'null'
          ? targetEmail
          : requesterEmail;

      if (email !== requesterEmail) {
        const requester = await usersRepo.findByEmail(requesterEmail);
        if (requester?.role !== 'admin') {
          throw new AppError('Forbidden access', 403, 'FORBIDDEN');
        }
      }

      return favoritesRepo.listByUserEmail(email);
    },

    async deleteFavorite(
      id: string,
      requesterEmail: string,
    ): Promise<DeleteResult> {
      if (!isStrictObjectId(id)) {
        throw new AppError('Invalid favorite id', 400, 'BAD_REQUEST');
      }

      const existing = await favoritesRepo.findById(id);
      if (!existing) {
        return { acknowledged: true, deletedCount: 0 };
      }

      if (existing.userEmail !== requesterEmail) {
        const requester = await usersRepo.findByEmail(requesterEmail);
        if (requester?.role !== 'admin') {
          throw new AppError('Forbidden access', 403, 'FORBIDDEN');
        }
      }

      return favoritesRepo.deleteById(id);
    },
  };
}

export type FavoritesService = ReturnType<typeof createFavoritesService>;
