import express from 'express';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  AppError,
  createErrorHandler,
  notFoundHandler,
} from '../../src/middleware/error-handler.js';
import { parseSchema, validateBody } from '../../src/middleware/validate.js';
import { createLogger } from '../../src/shared/logger.js';

describe('validation and error middleware', () => {
  const logger = createLogger('silent');

  it('validates body via validateBody and rejects invalid payloads with 400', async () => {
    const app = express();
    app.use(express.json());
    const BodySchema = z.object({ email: z.email() });

    app.post('/test', validateBody(BodySchema), (req, res) => {
      res.status(200).json(req.body);
    });
    app.use(createErrorHandler(logger));

    const bad = await request(app).post('/test').send({ email: 'not-an-email' });
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({
      error: 'Validation failed',
      status: 400,
      code: 'VALIDATION_ERROR',
    });

    const good = await request(app)
      .post('/test')
      .send({ email: 'user@example.com' });
    expect(good.status).toBe(200);
    expect(good.body).toEqual({ email: 'user@example.com' });
  });

  it('parses query objects via parseSchema without mutating req.query', () => {
    const QuerySchema = z.object({
      minAge: z.coerce.number().int().optional(),
    });

    expect(parseSchema(QuerySchema, { minAge: '22' })).toEqual({ minAge: 22 });
    expect(() => parseSchema(QuerySchema, { minAge: 'abc' })).toThrow();
  });

  it('formats AppError cleanly and hides internal details on unknown errors', async () => {
    const app = express();
    app.use(express.json({ limit: '50b' }));

    app.post('/json', (_req, res) => {
      res.status(200).json({ ok: true });
    });

    app.get('/app-error', () => {
      throw new AppError('Forbidden access', 403, 'FORBIDDEN');
    });
    app.get('/bad-id', () => {
      ObjectId.createFromHexString('invalid-object-id');
    });
    app.get('/boom', async () => {
      await Promise.resolve();
      throw new Error('sensitive database stack detail');
    });
    app.use(notFoundHandler);
    app.use(createErrorHandler(logger));

    const forbidden = await request(app).get('/app-error');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({
      error: 'Forbidden access',
      status: 403,
      code: 'FORBIDDEN',
    });

    const boom = await request(app).get('/boom');
    expect(boom.status).toBe(500);
    expect(boom.body).toEqual({
      error: 'Internal server error',
      status: 500,
      code: 'INTERNAL_ERROR',
    });
    expect(JSON.stringify(boom.body)).not.toContain('sensitive database');

    const missing = await request(app).get('/unknown-path');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({
      error: 'Not Found',
      status: 404,
    });

    const badId = await request(app).get('/bad-id');
    expect(badId.status).toBe(400);
    expect(badId.body).toEqual({
      error: 'Invalid request input',
      status: 400,
      code: 'BAD_REQUEST',
    });

    const malformedJson = await request(app)
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(malformedJson.status).toBe(400);
    expect(malformedJson.body.code).toBe('BAD_REQUEST');

    const tooLarge = await request(app)
      .post('/json')
      .send({ payload: 'x'.repeat(200) });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
