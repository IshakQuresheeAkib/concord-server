import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { createApp } from './create-app.js';
import {
  type AppEnv,
  DEFAULT_CLIENT_ORIGINS,
  parseEnv,
} from './config/env.js';
import { connectToDatabase, pingDatabase } from './db/client.js';
import { createMongoBiodatasRepository } from './modules/biodatas/biodatas.repository.js';
import { createMongoContactRequestsRepository } from './modules/contact-requests/contact-requests.repository.js';
import { createMongoFavoritesRepository } from './modules/favorites/favorites.repository.js';
import { createStripePaymentGateway } from './modules/payments/payments.gateway.js';
import { createMongoSuccessStoriesRepository } from './modules/success-stories/success-stories.repository.js';
import { createMongoUsersRepository } from './modules/users/users.repository.js';
import { type AppLogger, createLogger } from './shared/logger.js';

export interface InitializedRuntime {
  app: Express;
  env: AppEnv;
  logger: AppLogger;
  pingDb: () => Promise<boolean>;
}

export interface LazyRuntimeDeps {
  initialize: () => Promise<Pick<InitializedRuntime, 'app' | 'pingDb'>>;
  logger?: AppLogger;
}

/**
 * Connects to MongoDB, ensures indexes, and builds the configured Express app.
 */
export async function createInitializedRuntime(): Promise<InitializedRuntime> {
  const env = parseEnv();
  const logger = createLogger(env.LOG_LEVEL);
  const connection = await connectToDatabase(env, logger);
  const { collections, client } = connection;
  const pingDb = (): Promise<boolean> => pingDatabase(client);

  const app = createApp({
    env,
    logger,
    pingDb,
    usersRepo: createMongoUsersRepository(collections.users),
    biodatasRepo: createMongoBiodatasRepository(
      collections.biodatas,
      collections.premiumRequests,
      collections.counters,
    ),
    favoritesRepo: createMongoFavoritesRepository(collections.favorites),
    contactRequestsRepo: createMongoContactRequestsRepository(
      collections.contactRequests,
    ),
    successStoriesRepo: createMongoSuccessStoriesRepository(
      collections.successStories,
    ),
    paymentGateway: createStripePaymentGateway(env.STRIPE_SECRET_KEY),
  });

  return { app, env, logger, pingDb };
}

/**
 * Exports an Express instance immediately for serverless runtimes while initializing DB lazily once.
 */
export function createLazyExpressApp(deps?: LazyRuntimeDeps): Express {
  const gateway = express();
  const fallbackLogger =
    deps?.logger ?? createLogger(process.env.LOG_LEVEL ?? 'info');
  let initPromise: Promise<Pick<InitializedRuntime, 'app' | 'pingDb'>> | null =
    null;

  const getRuntime = (): Promise<Pick<InitializedRuntime, 'app' | 'pingDb'>> => {
    if (!initPromise) {
      const factory = deps?.initialize ?? createInitializedRuntime;
      initPromise = factory().catch((err: unknown) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  };

  gateway.use(async (req: Request, res: Response, next: NextFunction) => {
    try {
      const runtime = await getRuntime();
      runtime.app(req, res, next);
    } catch (err) {
      if (req.path === '/health') {
        fallbackLogger.warn({ err }, 'health check degraded during runtime init');
        res.status(503).json({ status: 'degraded', db: 'disconnected' });
        return;
      }
      next(err);
    }
  });

  gateway.use(helmet());
  gateway.use(
    cors({
      origin: [...DEFAULT_CLIENT_ORIGINS],
      credentials: true,
    }),
  );
  gateway.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      fallbackLogger.error({ err }, 'failed to initialize application runtime');
      res.status(500).json({
        error: 'Internal server error',
        status: 500,
        code: 'INTERNAL_ERROR',
      });
    },
  );

  return gateway;
}
