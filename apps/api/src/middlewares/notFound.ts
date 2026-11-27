import type { RequestHandler } from 'express';
import { ApiError } from '../errors/ApiError';

export const notFound: RequestHandler = (req) => {
  throw new ApiError('not_found', `There is no route ${req.method} ${req.path}`);
};
