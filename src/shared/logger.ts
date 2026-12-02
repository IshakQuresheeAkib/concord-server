import crypto from 'node:crypto';
import pino, { type Logger } from 'pino';
import { pinoHttp, type HttpLogger } from 'pino-http';

export type AppLogger = Logger;

/**
 * Builds a Pino logger that redacts cookies, auth headers, and secrets.
 */
export function createLogger(level = 'info'): AppLogger {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'res.headers["set-cookie"]',
        '*.password',
        '*.token',
        '*.clientSecret',
        '*.SECRET_KEY',
        '*.STRIPE_SECRET_KEY',
        '*.DB_PASS',
      ],
      censor: '[REDACTED]',
    },
  });
}

/**
 * Attaches structured HTTP request logging with a correlation ID header.
 */
export function createHttpLogger(logger: AppLogger): HttpLogger {
  return pinoHttp({
    logger,
    genReqId(req, res) {
      const existing = req.headers['x-request-id'];
      const id =
        typeof existing === 'string' && existing.length > 0
          ? existing
          : crypto.randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) {
        return 'error';
      }
      if (res.statusCode >= 400) {
        return 'warn';
      }
      return 'info';
    },
  });
}
