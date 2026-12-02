import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/test-app.js';

describe('Users module contract', () => {
  it('POST /users registers a new user with role="user" even if body passes role="admin"', async () => {
    const { app, dbState } = createTestContext();

    const res = await request(app).post('/users').send({
      name: 'Alice',
      email: 'alice@example.com',
      role: 'admin',
    });

    expect(res.status).toBe(200);
    expect(res.body.acknowledged).toBe(true);
    expect(res.body.insertedId).toBeTruthy();
    expect(dbState.users[0]?.role).toBe('user');
  });

  it('POST /users returns legacy message when user already exists', async () => {
    const { app } = createTestContext({
      seed: {
        users: [{ name: 'Alice', email: 'alice@example.com', role: 'user' }],
      },
    });

    const res = await request(app).post('/users').send({
      name: 'Alice',
      email: 'alice@example.com',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'User already exist',
      insertedId: null,
    });
  });

  it('POST /users recovers cleanly from concurrent E11000 duplicate-key errors', async () => {
    const { createUsersService } = await import(
      '../../src/modules/users/users.service.js'
    );
    const service = createUsersService({
      findAll: () => Promise.resolve([]),
      findByEmail: () => Promise.resolve(null),
      findPremiumEmails: () => Promise.resolve([]),
      countPremium: () => Promise.resolve(0),
      insertUser: () =>
        Promise.reject(Object.assign(new Error('dup key'), { code: 11000 })),
      updateRoleByEmail: () =>
        Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }),
    });

    const result = await service.registerUser({
      name: 'Race User',
      email: 'race@example.com',
    });
    expect(result).toEqual({
      message: 'User already exist',
      insertedId: null,
    });
  });

  it('GET /users/premium/:email handles undefined and non-existent emails safely', async () => {
    const { app } = createTestContext({
      seed: {
        users: [
          { name: 'Vip', email: 'vip@example.com', role: 'premium' },
          { name: 'Norm', email: 'norm@example.com', role: 'user' },
        ],
      },
    });

    const vipRes = await request(app).get('/users/premium/vip@example.com');
    expect(vipRes.status).toBe(200);
    expect(vipRes.body).toEqual({ premium: true });

    const normRes = await request(app).get('/users/premium/norm@example.com');
    expect(normRes.status).toBe(200);
    expect(normRes.body).toEqual({ premium: false });

    const undefRes = await request(app).get('/users/premium/undefined');
    expect(undefRes.status).toBe(200);
    expect(undefRes.body).toEqual({ premium: false });
  });

  it('GET /users/admin/:email enforces token ownership and returns admin status', async () => {
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [
          { name: 'Admin', email: 'admin@example.com', role: 'admin' },
          { name: 'Bob', email: 'bob@example.com', role: 'user' },
        ],
      },
    });

    const mismatch = await request(app)
      .get('/users/admin/admin@example.com')
      .set('Cookie', [issueAuthCookie('bob@example.com')]);
    expect(mismatch.status).toBe(401);
    expect(mismatch.body).toEqual({ error: 'Forbidden access', status: 401 });

    const adminRes = await request(app)
      .get('/users/admin/admin@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ admin: true });

    const bobRes = await request(app)
      .get('/users/admin/bob@example.com')
      .set('Cookie', [issueAuthCookie('bob@example.com')]);
    expect(bobRes.status).toBe(200);
    expect(bobRes.body).toEqual({ admin: false });
  });

  it('GET /users and PATCH /users/admin/:email require admin and support escaped search', async () => {
    const { app, issueAuthCookie } = createTestContext({
      seed: {
        users: [
          { name: 'Admin', email: 'admin@example.com', role: 'admin' },
          { name: 'Alice (Test)', email: 'alice@example.com', role: 'user' },
          { name: 'Bob', email: 'bob@example.com', role: 'user' },
        ],
      },
    });

    const userDenied = await request(app)
      .get('/users')
      .set('Cookie', [issueAuthCookie('bob@example.com')]);
    expect(userDenied.status).toBe(401);

    const searchRes = await request(app)
      .get('/users?userName=Alice%20(Test)')
      .set('Cookie', [issueAuthCookie('admin@example.com')]);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body).toHaveLength(1);
    expect(searchRes.body[0].email).toBe('alice@example.com');

    const patchDenied = await request(app)
      .patch('/users/admin/bob@example.com')
      .set('Cookie', [issueAuthCookie('bob@example.com')])
      .send({ role: 'admin' });
    expect(patchDenied.status).toBe(401);

    const patchOk = await request(app)
      .patch('/users/admin/bob@example.com')
      .set('Cookie', [issueAuthCookie('admin@example.com')])
      .send({ role: 'premium' });
    expect(patchOk.status).toBe(200);
    expect(patchOk.body.modifiedCount).toBe(1);
  });
});
