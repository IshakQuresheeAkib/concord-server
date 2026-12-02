import { isDuplicateKeyError } from '../../shared/mongo-errors.js';
import type {
  InsertResult,
  UpdateResult,
  UserDocument,
} from '../../shared/types.js';
import type { UsersRepository } from './users.repository.js';
import type { CreateUserDto, UpdateUserRoleDto } from './users.schemas.js';

export interface ExistingUserResult {
  message: 'User already exist';
  insertedId: null;
}

/**
 * Encapsulates user registration, role checks, and admin user updates.
 */
export function createUsersService(repo: UsersRepository) {
  return {
    listUsers(userName?: string): Promise<UserDocument[]> {
      return repo.findAll(userName);
    },

    async isPremium(email: string): Promise<{ premium: boolean }> {
      if (!email || email === 'undefined' || email === 'null') {
        return { premium: false };
      }
      const user = await repo.findByEmail(email);
      return { premium: user?.role === 'premium' };
    },

    async isAdmin(email: string): Promise<{ admin: boolean }> {
      const user = await repo.findByEmail(email);
      return { admin: user?.role === 'admin' };
    },

    async registerUser(
      dto: CreateUserDto,
    ): Promise<InsertResult | ExistingUserResult> {
      const existing = await repo.findByEmail(dto.email);
      if (existing) {
        return { message: 'User already exist', insertedId: null };
      }
      try {
        return await repo.insertUser({
          name: dto.name,
          email: dto.email,
          role: 'user',
        });
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          return { message: 'User already exist', insertedId: null };
        }
        throw err;
      }
    },

    updateUserRole(
      email: string,
      dto: UpdateUserRoleDto,
    ): Promise<UpdateResult> {
      return repo.updateRoleByEmail(email, dto.role);
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
