import type { Request } from 'express';
import { ApiError } from '../errors/ApiError';

/** A route parameter. The routes always declare it, so a missing one means there is nothing there. */
export function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') throw new ApiError('not_found', 'The resource does not exist');
  return value;
}
