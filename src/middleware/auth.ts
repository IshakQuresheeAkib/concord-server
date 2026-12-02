import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { JwtPayload, UserDocument } from '../shared/types.js';
import { AppError } from './error-handler.js';

export interface AuthMiddlewareDeps {
  jwtSecret: string;
  findUserByEmail: (email: string) => Promise<UserDocument | null>;
}

export interface AuthMiddleware {
  verifyToken: RequestHandler;
  requireAdmin: RequestHandler;
}

export function getAuthenticatedEmail(req: Request): string {
  const email = req.decode?.email;
  if (!email) {
    throw new AppError('Forbidden access', 401, 'UNAUTHORIZED');
  }
  return email;
}

function extractJwtEmail(decoded: unknown): string | null {
  if (typeof decoded !== 'object' || decoded === null) {
    return null;
  }
  const email = (decoded as { email?: unknown }).email;
  return typeof email === 'string' && email.length > 0 ? email : null;
}

/**
 * Builds cookie-based JWT verification and admin RBAC middleware.
 */
export function createAuthMiddleware(deps: AuthMiddlewareDeps): AuthMiddleware {
  const verifyToken: RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.token;

    if (typeof token !== 'string' || token.length === 0) {
      res.status(401).json({ error: 'Forbidden access', status: 401 });
      return;
    }

    try {
      const decoded = jwt.verify(token, deps.jwtSecret, {
        algorithms: ['HS256'],
      });
      const email = extractJwtEmail(decoded);
      if (!email) {
        res.status(403).json({ error: 'wrong access', status: 401 });
        return;
      }
      req.decode = decoded as JwtPayload;
      next();
    } catch {
      res.status(403).json({ error: 'wrong access', status: 401 });
    }
  };

  const requireAdmin: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const email = req.decode?.email;
    if (!email) {
      res.status(401).json({ message: 'Forbidden Access' });
      return;
    }

    const user = await deps.findUserByEmail(email);
    if (user?.role !== 'admin') {
      res.status(401).json({ message: 'Forbidden Access' });
      return;
    }

    next();
  };

  return { verifyToken, requireAdmin };
}
