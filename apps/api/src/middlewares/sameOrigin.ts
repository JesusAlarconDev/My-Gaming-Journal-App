import type { RequestHandler } from 'express';
import { ApiError } from '../errors/ApiError';

/**
 * A second guard against cross-site requests on the authentication routes, besides the cookie's
 * `SameSite=Strict` (RF-16). Browsers say where a request comes from in `Sec-Fetch-Site`; clients
 * that are not browsers do not send it. And only JSON is accepted: a form on another site cannot
 * send it, and a cross-origin `fetch` with it needs a CORS permission the API never gives.
 */
export const sameOrigin: RequestHandler = (req, _res, next) => {
  const site = req.get('Sec-Fetch-Site');
  if (site !== undefined && site !== 'same-origin' && site !== 'none') {
    throw new ApiError(
      'unauthorized',
      'Requests from other sites are not accepted',
      undefined,
      403,
    );
  }
  const type = req.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') {
    throw new ApiError('unauthorized', 'The request must be JSON', undefined, 403);
  }
  next();
};
