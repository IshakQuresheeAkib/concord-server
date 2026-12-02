import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AppEnv } from '../../config/env.js';
import type { JwtBodyDto } from './auth.schemas.js';

function getAuthCookieOptions(isProd: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'strict',
  };
}

/**
 * Handles JWT cookie issuance and clearing for concord-client Firebase sessions.
 */
export function createAuthController(env: AppEnv) {
  const isProd = env.NODE_ENV === 'production';
  const cookieOptions = getAuthCookieOptions(isProd);

  return {
    issueJwt: (req: Request, res: Response): void => {
      const { email } = req.body as JwtBodyDto;
      const token = jwt.sign({ email }, env.SECRET_KEY, { expiresIn: '1h' });

      res
        .cookie('token', token, { ...cookieOptions, maxAge: 60 * 60 * 1000 })
        .status(200)
        .json({ message: 'SUCCESS', token });
    },

    logout: (_req: Request, res: Response): void => {
      res
        .clearCookie('token', cookieOptions)
        .status(200)
        .json({ message: 'Logged out' });
    },
  };
}
