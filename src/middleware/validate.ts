import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';

/**
 * Validates input against a Zod schema at an HTTP boundary.
 */
export function parseSchema<T>(schema: z.ZodType<T>, input: unknown): T {
  return schema.parse(input);
}

/**
 * Middleware that validates and replaces req.body with the parsed DTO.
 */
export function validateBody<T>(schema: z.ZodType<T>): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body ?? {});
    next();
  };
}
