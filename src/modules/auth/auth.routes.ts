import { type RequestHandler, Router } from 'express';
import type { AppEnv } from '../../config/env.js';
import { validateBody } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { JwtBodySchema } from './auth.schemas.js';

export function createAuthRouter(
  env: AppEnv,
  authLimiter: RequestHandler,
): Router {
  const router = Router();
  const controller = createAuthController(env);

  router.post('/jwt', authLimiter, validateBody(JwtBodySchema), controller.issueJwt);
  router.post('/logout', controller.logout);

  return router;
}
