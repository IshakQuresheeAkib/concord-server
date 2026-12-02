import type { Request, Response } from 'express';
import { parseSchema } from '../../middleware/validate.js';
import {
  EmailParamSchema,
  ListUsersQuerySchema,
  type CreateUserDto,
  type UpdateUserRoleDto,
} from './users.schemas.js';
import type { UsersService } from './users.service.js';

export function createUsersController(service: UsersService) {
  return {
    listUsers: async (req: Request, res: Response): Promise<void> => {
      const { userName } = parseSchema(ListUsersQuerySchema, req.query);
      const users = await service.listUsers(userName);
      res.status(200).json(users);
    },

    getPremiumStatus: async (req: Request, res: Response): Promise<void> => {
      const { email } = parseSchema(EmailParamSchema, req.params);
      const result = await service.isPremium(email);
      res.status(200).json(result);
    },

    getAdminStatus: async (req: Request, res: Response): Promise<void> => {
      const { email } = parseSchema(EmailParamSchema, req.params);
      if (email !== req.decode?.email) {
        res.status(401).json({ error: 'Forbidden access', status: 401 });
        return;
      }
      const result = await service.isAdmin(email);
      res.status(200).json(result);
    },

    createUser: async (req: Request, res: Response): Promise<void> => {
      const dto = req.body as CreateUserDto;
      const result = await service.registerUser(dto);
      res.status(200).json(result);
    },

    updateUserRole: async (req: Request, res: Response): Promise<void> => {
      const { email } = parseSchema(EmailParamSchema, req.params);
      const dto = req.body as UpdateUserRoleDto;
      const result = await service.updateUserRole(email, dto);
      res.status(200).json(result);
    },
  };
}
