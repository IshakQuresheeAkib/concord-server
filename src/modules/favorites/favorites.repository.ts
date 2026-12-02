import { type Collection, ObjectId } from 'mongodb';
import type {
  DeleteResult,
  FavoriteDocument,
  InsertResult,
} from '../../shared/types.js';

export interface FavoritesRepository {
  findDuplicate(
    biodataId: number,
    userEmail: string,
  ): Promise<FavoriteDocument | null>;
  insertFavorite(
    favorite: Omit<FavoriteDocument, '_id'>,
  ): Promise<InsertResult>;
  listByUserEmail(userEmail: string): Promise<FavoriteDocument[]>;
  findById(id: string): Promise<FavoriteDocument | null>;
  deleteById(id: string): Promise<DeleteResult>;
}

/**
 * MongoDB-backed repository for saved favorite biodatas.
 */
export function createMongoFavoritesRepository(
  collection: Collection<FavoriteDocument>,
): FavoritesRepository {
  return {
    findDuplicate(
      biodataId: number,
      userEmail: string,
    ): Promise<FavoriteDocument | null> {
      return collection.findOne({
        BiodataId: { $in: [biodataId, String(biodataId)] },
        userEmail,
      });
    },

    async insertFavorite(
      favorite: Omit<FavoriteDocument, '_id'>,
    ): Promise<InsertResult> {
      const result = await collection.insertOne(favorite);
      return {
        acknowledged: result.acknowledged,
        insertedId: result.insertedId,
      };
    },

    listByUserEmail(userEmail: string): Promise<FavoriteDocument[]> {
      return collection.find({ userEmail }).toArray();
    },

    findById(id: string): Promise<FavoriteDocument | null> {
      return collection.findOne({ _id: new ObjectId(id) });
    },

    async deleteById(id: string): Promise<DeleteResult> {
      const result = await collection.deleteOne({ _id: new ObjectId(id) });
      return {
        acknowledged: result.acknowledged,
        deletedCount: result.deletedCount,
      };
    },
  };
}
