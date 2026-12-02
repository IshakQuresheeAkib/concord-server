import { Router } from 'express';
import type { AuthMiddleware } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createContactRequestsController } from './contact-requests.controller.js';
import {
  CreateContactRequestSchema,
  UpdateContactRequestBodySchema,
} from './contact-requests.schemas.js';
import type { ContactRequestsService } from './contact-requests.service.js';

export function createContactRequestsRouter(
  service: ContactRequestsService,
  auth: AuthMiddleware,
): Router {
  const router = Router();
  const controller = createContactRequestsController(service);

  router.post(
    '/contact-request',
    auth.verifyToken,
    validateBody(CreateContactRequestSchema),
    controller.createRequest,
  );
  router.get('/contact-request', auth.verifyToken, controller.getRequests);
  router.patch(
    '/contact-request/:id',
    auth.verifyToken,
    auth.requireAdmin,
    validateBody(UpdateContactRequestBodySchema),
    controller.updateStatus,
  );

  return router;
}
