import type { CookieOptions, Request, Response } from 'express';
import { SESSION_TTL_MS } from '../models/Session.model';

/** The refresh token's cookie (ADR-004). */
export const REFRESH_COOKIE = 'gj_refresh';

/**
 * Only sent to the authentication routes, never readable from JavaScript, never sent by another
 * site. No `__Host-` prefix: it requires `Path=/`, and the narrow path is what keeps the cookie
 * away from every other request.
 */
const OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/v1/auth',
};

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, { ...OPTIONS, maxAge: SESSION_TTL_MS });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, OPTIONS);
}

/** The refresh token the browser sent, if it looks like one (base64url). */
export function readRefreshCookie(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== REFRESH_COOKIE) continue;
    const value = part.slice(separator + 1).trim();
    return /^[\w-]+$/.test(value) ? value : undefined;
  }
  return undefined;
}
