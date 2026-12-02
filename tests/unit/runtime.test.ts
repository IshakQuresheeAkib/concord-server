import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CLIENT_ORIGINS } from '../../src/config/env.js';
import { createLazyExpressApp } from '../../src/runtime.js';
import { createLogger } from '../../src/shared/logger.js';
import { createTestContext } from '../helpers/test-app.js';

describe('createLazyExpressApp', () => {
  const silentLogger = createLogger('silent');

  it('delegates requests after lazy initialization and caches initialized app', async () => {
    let initCount = 0;
    const { app: innerApp } = createTestContext();

    const lazyApp = createLazyExpressApp({
      logger: silentLogger,
      initialize: () => {
        initCount += 1;
        return Promise.resolve({
          app: innerApp,
          pingDb: () => Promise.resolve(true),
        });
      },
    });

    const first = await request(lazyApp).get('/');
    const second = await request(lazyApp).get('/health');

    expect(first.status).toBe(200);
    expect(first.text).toBe('Hello World!');
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ status: 'ok', db: 'connected' });
    expect(initCount).toBe(1);
  });

  it('returns 503 on /health and retries initialization when DB startup fails transiently', async () => {
    let attempt = 0;
    const { app: innerApp } = createTestContext();

    const lazyApp = createLazyExpressApp({
      logger: silentLogger,
      initialize: () => {
        attempt += 1;
        if (attempt === 1) {
          return Promise.reject(new Error('Atlas unavailable'));
        }
        return Promise.resolve({
          app: innerApp,
          pingDb: () => Promise.resolve(true),
        });
      },
    });

    const down = await request(lazyApp).get('/health');
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ status: 'degraded', db: 'disconnected' });

    const recovered = await request(lazyApp).get('/health');
    expect(recovered.status).toBe(200);
    expect(recovered.body).toEqual({ status: 'ok', db: 'connected' });
    expect(attempt).toBe(2);
  });

  it('allows credentialed CORS requests from concord-matrimony.web.app by default', async () => {
    const { app: innerApp } = createTestContext({
      envOverrides: { CLIENT_ORIGINS: [...DEFAULT_CLIENT_ORIGINS] },
    });

    const lazyApp = createLazyExpressApp({
      logger: silentLogger,
      initialize: () =>
        Promise.resolve({
          app: innerApp,
          pingDb: () => Promise.resolve(true),
        }),
    });

    const res = await request(lazyApp)
      .get('/health')
      .set('Origin', 'https://concord-matrimony.web.app');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(
      'https://concord-matrimony.web.app',
    );
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});
