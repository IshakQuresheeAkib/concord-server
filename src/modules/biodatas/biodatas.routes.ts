import { Router } from 'express';
import type { AuthMiddleware } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createBiodatasController } from './biodatas.controller.js';
import {
  BiodataUpdateSchema,
  BiodataWriteSchema,
  PremiumRequestBodySchema,
} from './biodatas.schemas.js';
import type { BiodatasService } from './biodatas.service.js';

export function createBiodatasRouter(
  service: BiodatasService,
  auth: AuthMiddleware,
): Router {
  const router = Router();
  const controller = createBiodatasController(service);

  router.get('/biodatas', controller.listPublic);
  router.get('/biodatas-premium', controller.listPremium);
  router.get('/biodatas-count', controller.getCount);

  router.post(
    '/biodatas/admin/premium-request',
    auth.verifyToken,
    validateBody(PremiumRequestBodySchema),
    controller.submitPremiumRequest,
  );
  router.get(
    '/biodatas/admin/premium-request',
    auth.verifyToken,
    auth.requireAdmin,
    controller.listPremiumRequests,
  );
  router.delete(
    '/biodatas/admin/premium-request/:email',
    auth.verifyToken,
    auth.requireAdmin,
    controller.deletePremiumRequest,
  );

  router.post(
    '/biodatas',
    auth.verifyToken,
    validateBody(BiodataWriteSchema),
    controller.createBiodata,
  );
  router.put(
    '/biodatas',
    auth.verifyToken,
    validateBody(BiodataUpdateSchema),
    controller.updateBiodata,
  );
  router.get('/biodatas/:email', auth.verifyToken, controller.getByEmail);
  router.get(
    '/biodata-details/:id',
    auth.verifyToken,
    controller.getDetails,
  );

  return router;
}
