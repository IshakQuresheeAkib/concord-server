import type { Collection } from 'mongodb';
import type { SuccessStoryDocument } from '../../shared/types.js';

export interface SuccessStoriesRepository {
  findAll(): Promise<SuccessStoryDocument[]>;
}

/**
 * MongoDB-backed repository for public success stories.
 */
export function createMongoSuccessStoriesRepository(
  collection: Collection<SuccessStoryDocument>,
): SuccessStoriesRepository {
  return {
    findAll(): Promise<SuccessStoryDocument[]> {
      return collection.find().toArray();
    },
  };
}
