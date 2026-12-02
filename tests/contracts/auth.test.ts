import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/test-app.js';

describe('Auth, Root, and Health routes', () => {
  it('GET / returns legacy Hello World! text', async () => {
    const { app } = createTestContext();

    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.text).toBe('Hello World!');
  });

  it('GET /health returns 200 when database ping succeeds and 503 when degraded', async () => {
    const healthy = createTestContext({ dbHealthy: true });
    const okRes = await request(healthy.app).get('/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ status: 'ok', db: 'connected' });

    const degraded = createTestContext({ dbHealthy: false });
    const downRes = await request(degraded.app).get('/health');
    expect(downRes.status).toBe(503);
    expect(downRes.body).toEqual({ status: 'degraded', db: 'disconnected' });
  });

  it('POST /jwt sets an httpOnly token cookie and returns SUCCESS with token', async () => {
    const { app } = createTestContext();

    const res = await request(app)
      .post('/jwt')
      .send({ email: 'alice@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('SUCCESS');
    expect(typeof res.body.token).toBe('string');

    const cookies = res.get('Set-Cookie') ?? [];
    const tokenCookie = cookies.find((c) => c.startsWith('token='));
    expect(tokenCookie).toBeDefined();
    expect(tokenCookie).toContain('HttpOnly');
  });

  it('POST /jwt rejects missing or invalid email with 400', async () => {
    const { app } = createTestContext();

    const res = await request(app).post('/jwt').send({ email: 'invalid' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('POST /logout clears token cookie and returns Logged out', async () => {
    const { app } = createTestContext();

    const res = await request(app)
      .post('/logout')
      .send({ email: 'alice@example.com' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Logged out' });

    const cookies = res.get('Set-Cookie') ?? [];
    const cleared = cookies.find((c) => c.startsWith('token='));
    expect(cleared).toContain('token=;');
  });

  it('sets Secure and SameSite=None cookies when NODE_ENV is production', async () => {
    const { app } = createTestContext({
      envOverrides: { NODE_ENV: 'production' },
    });

    const jwtRes = await request(app)
      .post('/jwt')
      .send({ email: 'prod@example.com' });
    const jwtCookie = (jwtRes.get('Set-Cookie') ?? []).find((c) =>
      c.startsWith('token='),
    );
    expect(jwtCookie).toContain('Secure');
    expect(jwtCookie).toContain('SameSite=None');

    const logoutRes = await request(app)
      .post('/logout')
      .send({ email: 'prod@example.com' });
    const logoutCookie = (logoutRes.get('Set-Cookie') ?? []).find((c) =>
      c.startsWith('token='),
    );
    expect(logoutCookie).toContain('Secure');
    expect(logoutCookie).toContain('SameSite=None');
  });

  it('enforces auth rate limiting when rateLimitEnabled is true', async () => {
    const { app } = createTestContext({ rateLimitEnabled: true });

    let lastStatus = 200;
    for (let i = 0; i < 62; i += 1) {
      const res = await request(app)
        .post('/jwt')
        .send({ email: 'burst@example.com' });
      lastStatus = res.status;
      if (lastStatus === 429) {
        break;
      }
    }

    expect(lastStatus).toBe(429);
  });
});
