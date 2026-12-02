import type { ApiErrorDetail } from '@game-journal/contracts';
import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ApiError } from '../errors/ApiError';
import { isObjectId } from '../models/fields';

function details(error: z.ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
    message: issue.message,
  }));
}

/** The value as the schema reads it; otherwise `invalid`, naming the fields that failed. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError('invalid', 'The request is not valid', details(result.error));
  }
  return result.data;
}

/**
 * Checks the body against a schema and replaces it with the result, so fields the schema does not
 * know never reach the controller.
 */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = parse(schema, req.body);
    next();
  };
}

/** An id that is not an ObjectId cannot exist, so it is `not_found`, like any unknown id. */
export function validateObjectId(param: string): RequestHandler {
  return (req, _res, next) => {
    const value = req.params[param];
    if (!isObjectId(value)) {
      throw new ApiError('not_found', `There is nothing with the id ${String(value)}`);
    }
    next();
  };
}
