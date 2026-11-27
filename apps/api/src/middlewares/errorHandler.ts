import type { ApiErrorBody } from '@game-journal/contracts';
import type { ErrorRequestHandler, Response } from 'express';
import { ApiError } from '../errors/ApiError';

function send(res: Response, error: ApiError): void {
  const body: ApiErrorBody = { error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  res.status(error.status).json(body);
}

/** Has the `type` that Express's body parser puts on its errors. */
function parserErrorType(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'type' in error ? error.type : undefined;
}

/** The last middleware: every error leaves the API with the same shape and no internal details. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ApiError) {
    send(res, error);
    return;
  }
  const type = parserErrorType(error);
  if (type === 'entity.parse.failed') {
    send(res, new ApiError('invalid', 'The body is not valid JSON'));
    return;
  }
  if (type === 'entity.too.large') {
    send(res, new ApiError('invalid', 'The body is too large', undefined, 413));
    return;
  }
  if (error instanceof Error && error.name === 'CastError') {
    send(res, new ApiError('not_found', 'The resource does not exist'));
    return;
  }
  if (process.env.NODE_ENV !== 'test') console.error(error);
  send(res, new ApiError('internal', 'Something went wrong'));
};
