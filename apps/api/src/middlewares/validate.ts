import type { ApiErrorDetail } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ApiError } from '../errors/ApiError';

const OBJECT_ID = /^[a-f\d]{24}$/i;

function details(error: z.ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
    message: issue.message,
  }));
}

/**
 * Checks the body against a schema and replaces it with the result, so fields the schema does not
 * know never reach the controller.
 */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw new ApiError('invalid', 'The request is not valid', details(result.error));
    }
    req.body = result.data;
    next();
  };
}

/** An id that is not an ObjectId cannot exist, so it is `not_found`, like any unknown id. */
export function validateObjectId(param: string): RequestHandler {
  return (req, _res, next) => {
    const value = req.params[param];
    if (typeof value !== 'string' || !OBJECT_ID.test(value)) {
      throw new ApiError('not_found', `There is nothing with the id ${String(value)}`);
    }
    next();
  };
}
