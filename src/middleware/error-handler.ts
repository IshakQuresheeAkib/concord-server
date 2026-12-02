import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { ZodError, z } from 'zod';
import type { AppLogger } from '../shared/logger.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number,
    code = 'APP_ERROR',
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: 'Not Found',
    status: 404,
    path: req.originalUrl,
  });
}

function isMalformedJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400
  );
}

function isBsonError(err: unknown): boolean {
  return err instanceof Error && err.name === 'BSONError';
}

function isPayloadTooLargeError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    ((err as { type?: unknown }).type === 'entity.too.large' ||
      (err as { status?: unknown }).status === 413)
  );
}

/**
 * Centralized Express 5 error middleware preserving safe JSON payloads.
 */
export function createErrorHandler(logger: AppLogger): ErrorRequestHandler {
  return (
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const requestId = req.headers['x-request-id'];

    if (err instanceof AppError) {
      logger.warn(
        { err: err.message, code: err.code, status: err.statusCode, requestId },
        'handled application error',
      );
      res.status(err.statusCode).json({
        error: err.message,
        status: err.statusCode,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
      return;
    }

    if (err instanceof ZodError) {
      const details = z.flattenError(err);
      logger.warn({ code: 'VALIDATION_ERROR', requestId }, 'validation error');
      res.status(400).json({
        error: 'Validation failed',
        status: 400,
        code: 'VALIDATION_ERROR',
        details,
      });
      return;
    }

    if (isPayloadTooLargeError(err)) {
      logger.warn({ code: 'PAYLOAD_TOO_LARGE', requestId }, 'payload too large');
      res.status(413).json({
        error: 'Request payload too large',
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }

    if (isBsonError(err) || isMalformedJsonError(err)) {
      logger.warn({ code: 'BAD_REQUEST', requestId }, 'malformed request input');
      res.status(400).json({
        error: 'Invalid request input',
        status: 400,
        code: 'BAD_REQUEST',
      });
      return;
    }

    logger.error({ err, requestId }, 'unhandled server error');
    res.status(500).json({
      error: 'Internal server error',
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  };
}
