import { type RequestHandler, Router } from 'express';
import type { AuthMiddleware } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createUsersController } from './users.controller.js';
import {
  CreateUserBodySchema,
  UpdateUserRoleBodySchema,
} from './users.schemas.js';
import type { UsersService } from './users.service.js';

export function createUsersRouter(
  service: UsersService,
  auth: AuthMiddleware,
  authLimiter: RequestHandler,
): Router {
  const router = Router();
  const controller = createUsersController(service);

  router.get('/users', auth.verifyToken, auth.requireAdmin, controller.listUsers);
  router.get('/users/premium/:email', controller.getPremiumStatus);
  router.get('/users/admin/:email', auth.verifyToken, controller.getAdminStatus);
  router.post(
    '/users',
    authLimiter,
    validateBody(CreateUserBodySchema),
    controller.createUser,
  );
  router.patch(
    '/users/admin/:email',
    auth.verifyToken,
    auth.requireAdmin,
    validateBody(UpdateUserRoleBodySchema),
    controller.updateUserRole,
  );

  return router;
}
