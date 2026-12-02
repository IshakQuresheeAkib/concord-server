import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CLIENT_ORIGINS,
  buildMongoUri,
  parseEnv,
} from '../../src/config/env.js';

const validBaseEnv: NodeJS.ProcessEnv = {
  DB_USER: 'test-user',
  DB_PASS: 'test-pass',
  SECRET_KEY: 'super-secret-jwt-key',
  STRIPE_SECRET_KEY: 'sk_test_12345',
};

describe('parseEnv', () => {
  it('parses required variables and applies defaults', () => {
    const config = parseEnv(validBaseEnv);

    expect(config.DB_USER).toBe('test-user');
    expect(config.DB_PASS).toBe('test-pass');
    expect(config.SECRET_KEY).toBe('super-secret-jwt-key');
    expect(config.STRIPE_SECRET_KEY).toBe('sk_test_12345');
    expect(config.PORT).toBe(5000);
    expect(config.NODE_ENV).toBe('development');
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.CLIENT_ORIGINS).toEqual(DEFAULT_CLIENT_ORIGINS);
    expect(config.CLIENT_ORIGINS).toContain('https://concord-matrimony.web.app');
    expect(config.CLIENT_ORIGINS).toContain(
      'https://concord-matrimony.firebaseapp.com',
    );
    expect(config.CLIENT_ORIGINS).toContain('https://assignment-12-847d7.web.app');
  });

  it('rejects when required legacy variables are missing', () => {
    expect(() => parseEnv({ DB_USER: 'only-user' })).toThrow(/Invalid environment/);
  });

  it('parses custom PORT, NODE_ENV, LOG_LEVEL, and comma-separated CLIENT_ORIGINS', () => {
    const config = parseEnv({
      ...validBaseEnv,
      PORT: '8080',
      NODE_ENV: 'production',
      LOG_LEVEL: 'warn',
      CLIENT_ORIGINS: ' https://app.example.com , http://localhost:5173 ',
    });

    expect(config.PORT).toBe(8080);
    expect(config.NODE_ENV).toBe('production');
    expect(config.LOG_LEVEL).toBe('warn');
    expect(config.CLIENT_ORIGINS).toEqual([
      'https://app.example.com',
      'http://localhost:5173',
    ]);
  });

  it('allows MONGODB_URI to stand in when DB_USER and DB_PASS are omitted', () => {
    const config = parseEnv({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/concordDB',
      SECRET_KEY: 'secret',
      STRIPE_SECRET_KEY: 'sk_test_abc',
    });

    expect(buildMongoUri(config)).toBe('mongodb://127.0.0.1:27017/concordDB');
  });

  it('builds the Atlas connection URI from DB_USER and DB_PASS with URL encoding', () => {
    const config = parseEnv({
      ...validBaseEnv,
      DB_USER: 'user@name',
      DB_PASS: 'p@ss:word',
    });

    expect(buildMongoUri(config)).toBe(
      'mongodb+srv://user%40name:p%40ss%3Aword@cluster0.vuba6ki.mongodb.net/?retryWrites=true&w=majority',
    );
  });
});
