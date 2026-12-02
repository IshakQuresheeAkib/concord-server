import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

export interface RateLimiters {
  authLimiter: RequestHandler;
  paymentLimiter: RequestHandler;
}

const WINDOW_MS = 15 * 60 * 1000;

/**
 * Creates targeted rate limiters for auth and payment endpoints.
 */
export function createRateLimiters(enabled: boolean): RateLimiters {
  const skip = (): boolean => !enabled;

  const authLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip,
    message: {
      error: 'Too many authentication requests, please try again later',
      status: 429,
      code: 'RATE_LIMITED',
    },
  });

  const paymentLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip,
    message: {
      error: 'Too many payment requests, please try again later',
      status: 429,
      code: 'RATE_LIMITED',
    },
  });

  return { authLimiter, paymentLimiter };
}
