import express from 'express';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAuthMiddleware } from '../../src/middleware/auth.js';

describe('createAuthMiddleware', () => {
  const secret = 'test-secret';

  function buildTestRouter(adminEmails: string[] = []) {
    const app = express();
    app.use(cookieParser());
    const { verifyToken, requireAdmin } = createAuthMiddleware({
      jwtSecret: secret,
      findUserByEmail: (email) =>
        Promise.resolve(
          adminEmails.includes(email)
            ? { name: 'Admin', email, role: 'admin' }
            : { name: 'User', email, role: 'user' },
        ),
    });

    app.get('/protected', verifyToken, (req, res) => {
      res.json({ email: req.decode?.email });
    });

    app.get('/admin', verifyToken, requireAdmin, (_req, res) => {
      res.json({ ok: true });
    });

    return app;
  }

  it('returns 401 when token cookie is missing', async () => {
    const app = buildTestRouter();
    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Forbidden access', status: 401 });
  });

  it('returns 403 when token cookie is invalid or expired', async () => {
    const app = buildTestRouter();
    const res = await request(app)
      .get('/protected')
      .set('Cookie', ['token=invalid.jwt.value']);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'wrong access', status: 401 });
  });

  it('attaches req.decode for valid token cookie', async () => {
    const app = buildTestRouter();
    const token = jwt.sign({ email: 'user@example.com' }, secret, {
      expiresIn: '1h',
    });

    const res = await request(app)
      .get('/protected')
      .set('Cookie', [`token=${token}`]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: 'user@example.com' });
  });

  it('blocks non-admin callers on requireAdmin and allows admins', async () => {
    const app = buildTestRouter(['admin@example.com']);
    const userToken = jwt.sign({ email: 'user@example.com' }, secret, {
      expiresIn: '1h',
    });
    const adminToken = jwt.sign({ email: 'admin@example.com' }, secret, {
      expiresIn: '1h',
    });

    const denied = await request(app)
      .get('/admin')
      .set('Cookie', [`token=${userToken}`]);
    expect(denied.status).toBe(401);
    expect(denied.body).toEqual({ message: 'Forbidden Access' });

    const allowed = await request(app)
      .get('/admin')
      .set('Cookie', [`token=${adminToken}`]);
    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({ ok: true });
  });
});
