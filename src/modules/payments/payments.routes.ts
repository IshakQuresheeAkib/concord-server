import { type Request, type RequestHandler, type Response, Router } from 'express';
import { z } from 'zod';
import type { AuthMiddleware } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import {
  CONTACT_UNLOCK_PRICE_CENTS,
  type PaymentGateway,
} from './payments.gateway.js';

const CreatePaymentIntentSchema = z.object({
  price: z.coerce.number().optional(),
});

export function createPaymentsRouter(
  gateway: PaymentGateway,
  auth: AuthMiddleware,
  paymentLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/create-payment-intent',
    auth.verifyToken,
    paymentLimiter,
    validateBody(CreatePaymentIntentSchema),
    async (_req: Request, res: Response) => {
      // Server enforces canonical $500 price regardless of client-submitted amount.
      const result = await gateway.createPaymentIntent(
        CONTACT_UNLOCK_PRICE_CENTS,
        'usd',
      );
      res.status(200).json(result);
    },
  );

  return router;
}
