import type { Collection, Filter } from 'mongodb';
import type {
  InsertResult,
  UpdateResult,
  UserDocument,
  UserRole,
} from '../../shared/types.js';

export interface UsersRepository {
  findAll(userName?: string): Promise<UserDocument[]>;
  findByEmail(email: string): Promise<UserDocument | null>;
  findPremiumEmails(): Promise<string[]>;
  countPremium(): Promise<number>;
  insertUser(user: Omit<UserDocument, '_id'>): Promise<InsertResult>;
  updateRoleByEmail(email: string, role: UserRole): Promise<UpdateResult>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * MongoDB-backed repository for user records and role management.
 */
export function createMongoUsersRepository(
  collection: Collection<UserDocument>,
): UsersRepository {
  return {
    async findAll(userName?: string): Promise<UserDocument[]> {
      const trimmed = userName?.trim();
      const filter: Filter<UserDocument> =
        trimmed && trimmed.length > 0
          ? { name: { $regex: escapeRegex(trimmed), $options: 'i' } }
          : {};
      return collection.find(filter).toArray();
    },

    findByEmail(email: string): Promise<UserDocument | null> {
      return collection.findOne({ email });
    },

    async findPremiumEmails(): Promise<string[]> {
      const users = await collection
        .find({ role: 'premium' }, { projection: { email: 1 } })
        .toArray();
      return users
        .map((user) => user.email)
        .filter((email) => typeof email === 'string' && email.length > 0);
    },

    countPremium(): Promise<number> {
      return collection.countDocuments({ role: 'premium' });
    },

    async insertUser(user: Omit<UserDocument, '_id'>): Promise<InsertResult> {
      const result = await collection.insertOne(user);
      return {
        acknowledged: result.acknowledged,
        insertedId: result.insertedId,
      };
    },

    async updateRoleByEmail(
      email: string,
      role: UserRole,
    ): Promise<UpdateResult> {
      const result = await collection.updateOne(
        { email },
        { $set: { role } },
      );
      return {
        acknowledged: result.acknowledged,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    },
  };
}
