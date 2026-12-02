import { type Collection, ObjectId } from 'mongodb';
import type {
  ContactRequestDocument,
  ContactRequestStatus,
  InsertResult,
  UpdateResult,
} from '../../shared/types.js';

export interface ContactRequestsRepository {
  insertRequest(
    request: Omit<ContactRequestDocument, '_id'>,
  ): Promise<InsertResult>;
  findByBiodataAndUser(
    biodataId: number,
    userEmail: string,
  ): Promise<ContactRequestDocument | null>;
  listByUserEmail(userEmail: string): Promise<ContactRequestDocument[]>;
  listAll(): Promise<ContactRequestDocument[]>;
  updateStatusById(
    id: string,
    status: ContactRequestStatus,
  ): Promise<UpdateResult>;
}

/**
 * MongoDB-backed repository for contact access requests.
 */
export function createMongoContactRequestsRepository(
  collection: Collection<ContactRequestDocument>,
): ContactRequestsRepository {
  return {
    async insertRequest(
      request: Omit<ContactRequestDocument, '_id'>,
    ): Promise<InsertResult> {
      const result = await collection.insertOne(request);
      return {
        acknowledged: result.acknowledged,
        insertedId: result.insertedId,
      };
    },

    findByBiodataAndUser(
      biodataId: number,
      userEmail: string,
    ): Promise<ContactRequestDocument | null> {
      return collection.findOne({ BiodataId: biodataId, UserEmail: userEmail });
    },

    listByUserEmail(userEmail: string): Promise<ContactRequestDocument[]> {
      return collection.find({ UserEmail: userEmail }).toArray();
    },

    listAll(): Promise<ContactRequestDocument[]> {
      return collection.find().toArray();
    },

    async updateStatusById(
      id: string,
      status: ContactRequestStatus,
    ): Promise<UpdateResult> {
      const result = await collection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { Status: status } },
      );
      return {
        acknowledged: result.acknowledged,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    },
  };
}
