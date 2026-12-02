import { z } from 'zod';

export const DEFAULT_CLIENT_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'https://assignment-12-847d7.web.app',
  'https://assignment-12-847d7.firebaseapp.com',
  'https://concord-matrimony.web.app',
  'https://concord-matrimony.firebaseapp.com',
] as const;

const RawEnvSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    MONGODB_URI: z.string().trim().min(1).optional(),
    DB_USER: z.string().trim().min(1).optional(),
    DB_PASS: z.string().trim().min(1).optional(),
    SECRET_KEY: z.string().min(1, 'SECRET_KEY is required'),
    STRIPE_SECRET_KEY: z.string().min(1, 'STRIPE_SECRET_KEY is required'),
    CLIENT_ORIGINS: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.MONGODB_URI && (!data.DB_USER || !data.DB_PASS)) {
      ctx.addIssue({
        code: 'custom',
        path: ['DB_USER'],
        message: 'DB_USER and DB_PASS are required when MONGODB_URI is not set',
      });
    }
  });

export interface AppEnv {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  MONGODB_URI?: string;
  DB_USER?: string;
  DB_PASS?: string;
  SECRET_KEY: string;
  STRIPE_SECRET_KEY: string;
  CLIENT_ORIGINS: string[];
}

function parseClientOrigins(raw?: string): string[] {
  if (!raw?.trim()) {
    return [...DEFAULT_CLIENT_ORIGINS];
  }
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return origins.length > 0 ? origins : [...DEFAULT_CLIENT_ORIGINS];
}

/**
 * Validates environment variables at the boundary and returns typed app configuration.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = RawEnvSchema.safeParse(source);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const details = JSON.stringify({
      formErrors: flat.formErrors,
      fieldErrors: flat.fieldErrors,
    });
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return {
    NODE_ENV: parsed.data.NODE_ENV,
    PORT: parsed.data.PORT,
    LOG_LEVEL: parsed.data.LOG_LEVEL,
    MONGODB_URI: parsed.data.MONGODB_URI,
    DB_USER: parsed.data.DB_USER,
    DB_PASS: parsed.data.DB_PASS,
    SECRET_KEY: parsed.data.SECRET_KEY,
    STRIPE_SECRET_KEY: parsed.data.STRIPE_SECRET_KEY,
    CLIENT_ORIGINS: parseClientOrigins(parsed.data.CLIENT_ORIGINS),
  };
}

/**
 * Builds the MongoDB connection URI, preferring MONGODB_URI when provided.
 */
export function buildMongoUri(
  config: Pick<AppEnv, 'MONGODB_URI' | 'DB_USER' | 'DB_PASS'>,
): string {
  if (config.MONGODB_URI) {
    return config.MONGODB_URI;
  }
  if (!config.DB_USER || !config.DB_PASS) {
    throw new Error('DB_USER and DB_PASS are required when MONGODB_URI is unset');
  }
  const user = encodeURIComponent(config.DB_USER);
  const pass = encodeURIComponent(config.DB_PASS);
  return `mongodb+srv://${user}:${pass}@cluster0.vuba6ki.mongodb.net/?retryWrites=true&w=majority`;
}
