import { normalizeEmail } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ApiError } from '../errors/ApiError';

export interface Limit {
  windowMs: number;
  limit: number;
}

/** How many attempts each route allows (RF-15). They slow down whoever exceeds them; no account is locked. */
export interface RateLimitSettings {
  /** Failed sign-ins for one email from one address. */
  loginFailures: Limit;
  /** Every sign-in from one address. */
  loginTotal: Limit;
  register: Limit;
  refresh: Limit;
  /** Password changes of one player. */
  password: Limit;
  /** Catalogue requests of one player, so that nobody uses up the provider's allowance. */
  catalog: Limit;
  /** Screenshots one player uploads, so that nobody uses up the storage's allowance. */
  captures: Limit;
}

const MINUTE = 60_000;

export const DEFAULT_RATE_LIMITS: RateLimitSettings = {
  loginFailures: { windowMs: 15 * MINUTE, limit: 5 },
  loginTotal: { windowMs: 15 * MINUTE, limit: 50 },
  register: { windowMs: 60 * MINUTE, limit: 10 },
  refresh: { windowMs: 15 * MINUTE, limit: 120 },
  password: { windowMs: 15 * MINUTE, limit: 5 },
  catalog: { windowMs: MINUTE, limit: 60 },
  captures: { windowMs: 60 * MINUTE, limit: 60 },
};

export interface RateLimits {
  login: RequestHandler[];
  register: RequestHandler;
  refresh: RequestHandler;
  password: RequestHandler;
  catalog: RequestHandler;
  captures: RequestHandler;
}

/*
 * Counted by the address of the connection (the library's default key, `ipKeyGenerator(req.ip)`).
 * `trust proxy` stays off, so it cannot be faked with `X-Forwarded-For`; IPv6 addresses are grouped
 * by /56, as one home usually has one. A custom key calls `ipKeyGenerator` itself: the library
 * checks that it does.
 */
function limiter(
  { windowMs, limit }: Limit,
  options: Parameters<typeof rateLimit>[0] = {},
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new ApiError('rate_limited', 'Too many attempts. Try again in a few minutes'));
    },
    ...options,
  });
}

/** One set per app, so every app (and every test) starts counting from zero. */
export function createRateLimits(settings: RateLimitSettings = DEFAULT_RATE_LIMITS): RateLimits {
  return {
    login: [
      limiter(settings.loginFailures, {
        skipSuccessfulRequests: true,
        keyGenerator: (req) => {
          const email: unknown = (req.body as { email?: unknown } | undefined)?.email;
          const address = ipKeyGenerator(req.ip ?? '');
          return `${address}|${typeof email === 'string' ? normalizeEmail(email) : ''}`;
        },
      }),
      limiter(settings.loginTotal),
    ],
    register: limiter(settings.register),
    refresh: limiter(settings.refresh),
    // After `authenticate`: counted per player.
    password: limiter(settings.password, { keyGenerator: (req) => req.userId }),
    catalog: limiter(settings.catalog, { keyGenerator: (req) => req.userId }),
    captures: limiter(settings.captures, { keyGenerator: (req) => req.userId }),
  };
}
