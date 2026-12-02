import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import { createApp, type AppDependencies } from '../../src/create-app.js';
import type { AppEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/shared/logger.js';
import {
  createFakeBiodatasRepository,
  createFakeContactRequestsRepository,
  createFakeDbState,
  createFakeFavoritesRepository,
  createFakeSuccessStoriesRepository,
  createFakeUsersRepository,
  type FakeDbState,
} from './fake-db.js';

export interface TestContextOptions {
  dbHealthy?: boolean;
  seed?: Partial<FakeDbState>;
  envOverrides?: Partial<AppEnv>;
  rateLimitEnabled?: boolean;
}

export interface TestContext {
  app: Express;
  env: AppEnv;
  dbState: FakeDbState;
  recordedPaymentAmounts: number[];
  issueAuthCookie: (email: string) => string;
}

export function createTestContext(options: TestContextOptions = {}): TestContext {
  const env: AppEnv = {
    NODE_ENV: 'test',
    PORT: 5000,
    LOG_LEVEL: 'silent',
    DB_USER: 'test-user',
    DB_PASS: 'test-pass',
    SECRET_KEY: 'test-jwt-secret-key',
    STRIPE_SECRET_KEY: 'sk_test_fake',
    CLIENT_ORIGINS: ['http://localhost:5173'],
    ...options.envOverrides,
  };

  const dbState = createFakeDbState(options.seed);
  const logger = createLogger('silent');
  const recordedPaymentAmounts: number[] = [];

  const deps: AppDependencies = {
    env,
    logger,
    pingDb: () => Promise.resolve(options.dbHealthy ?? true),
    usersRepo: createFakeUsersRepository(dbState),
    biodatasRepo: createFakeBiodatasRepository(dbState),
    favoritesRepo: createFakeFavoritesRepository(dbState),
    contactRequestsRepo: createFakeContactRequestsRepository(dbState),
    successStoriesRepo: createFakeSuccessStoriesRepository(dbState),
    paymentGateway: {
      createPaymentIntent(amountCents: number) {
        recordedPaymentAmounts.push(amountCents);
        return Promise.resolve({
          clientSecret: `pi_test_secret_${amountCents}`,
        });
      },
    },
    rateLimitEnabled: options.rateLimitEnabled ?? false,
  };

  const app = createApp(deps);

  const issueAuthCookie = (email: string): string => {
    const token = jwt.sign({ email }, env.SECRET_KEY, { expiresIn: '1h' });
    return `token=${token}`;
  };

  return { app, env, dbState, recordedPaymentAmounts, issueAuthCookie };
}
