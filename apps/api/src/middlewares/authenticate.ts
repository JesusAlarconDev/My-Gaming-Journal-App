import type { RequestHandler } from 'express';
import { ApiError } from '../errors/ApiError';
import type { AuthService } from '../services/auth.service';

const BEARER = /^Bearer ([\w.-]+)$/i;

/**
 * Lets the request through only with a valid access token whose session is still open, and says
 * whose it is (`req.userId`, `req.sessionId`). Never says why a token was refused.
 */
export function authenticate(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = BEARER.exec(req.get('Authorization') ?? '')?.[1];
    if (!token) throw new ApiError('unauthorized', 'Sign in to continue');
    const { userId, sessionId } = await auth.authenticate(token);
    req.userId = userId;
    req.sessionId = sessionId;
    next();
  };
}
