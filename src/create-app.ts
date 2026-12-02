import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { AppEnv } from './config/env.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createRateLimiters } from './middleware/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { BiodatasRepository } from './modules/biodatas/biodatas.repository.js';
import { createBiodatasRouter } from './modules/biodatas/biodatas.routes.js';
import { createBiodatasService } from './modules/biodatas/biodatas.service.js';
import type { ContactRequestsRepository } from './modules/contact-requests/contact-requests.repository.js';
import { createContactRequestsRouter } from './modules/contact-requests/contact-requests.routes.js';
import { createContactRequestsService } from './modules/contact-requests/contact-requests.service.js';
import type { FavoritesRepository } from './modules/favorites/favorites.repository.js';
import { createFavoritesRouter } from './modules/favorites/favorites.routes.js';
import { createFavoritesService } from './modules/favorites/favorites.service.js';
import type { PaymentGateway } from './modules/payments/payments.gateway.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import type { SuccessStoriesRepository } from './modules/success-stories/success-stories.repository.js';
import { createSuccessStoriesRouter } from './modules/success-stories/success-stories.routes.js';
import type { UsersRepository } from './modules/users/users.repository.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createUsersService } from './modules/users/users.service.js';
import { type AppLogger, createHttpLogger } from './shared/logger.js';

export interface AppDependencies {
  env: AppEnv;
  logger: AppLogger;
  pingDb: () => Promise<boolean>;
  usersRepo: UsersRepository;
  biodatasRepo: BiodatasRepository;
  favoritesRepo: FavoritesRepository;
  contactRequestsRepo: ContactRequestsRepository;
  successStoriesRepo: SuccessStoriesRepository;
  paymentGateway: PaymentGateway;
  rateLimitEnabled?: boolean;
}

/**
 * Builds the Express 5 application with injectable runtime dependencies.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  const rateLimiters = createRateLimiters(
    deps.rateLimitEnabled ?? deps.env.NODE_ENV !== 'test',
  );
  const auth = createAuthMiddleware({
    jwtSecret: deps.env.SECRET_KEY,
    findUserByEmail: (email) => deps.usersRepo.findByEmail(email),
  });
  const usersService = createUsersService(deps.usersRepo);
  const biodatasService = createBiodatasService(
    deps.biodatasRepo,
    deps.usersRepo,
  );
  const favoritesService = createFavoritesService(
    deps.favoritesRepo,
    deps.usersRepo,
  );
  const contactRequestsService = createContactRequestsService(
    deps.contactRequestsRepo,
    deps.biodatasRepo,
    deps.usersRepo,
  );

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: deps.env.CLIENT_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (deps.env.NODE_ENV !== 'test') {
    app.use(createHttpLogger(deps.logger));
  }

  app.get('/', (_req: Request, res: Response) => {
    res.status(200).send('Hello World!');
  });

  app.get('/health', async (_req: Request, res: Response) => {
    const healthy = await deps.pingDb();
    if (!healthy) {
      res.status(503).json({ status: 'degraded', db: 'disconnected' });
      return;
    }
    res.status(200).json({ status: 'ok', db: 'connected' });
  });

  app.use(createAuthRouter(deps.env, rateLimiters.authLimiter));
  app.use(createUsersRouter(usersService, auth, rateLimiters.authLimiter));
  app.use(createBiodatasRouter(biodatasService, auth));
  app.use(createFavoritesRouter(favoritesService, auth));
  app.use(
    createPaymentsRouter(deps.paymentGateway, auth, rateLimiters.paymentLimiter),
  );
  app.use(createContactRequestsRouter(contactRequestsService, auth));
  app.use(createSuccessStoriesRouter(deps.successStoriesRepo));

  app.use(notFoundHandler);
  app.use(createErrorHandler(deps.logger));

  return app;
}
