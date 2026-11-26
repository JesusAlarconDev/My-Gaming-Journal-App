export type ServiceErrorCode =
  | 'duplicate_entry'
  | 'duplicate_game'
  | 'duplicate_bookmark'
  | 'bookmark_limit'
  | 'not_found'
  | 'invalid';

/** What a service raises for a problem the caller can recognise, so views never parse messages. */
export class ServiceError extends Error {
  readonly code: ServiceErrorCode;

  constructor(code: ServiceErrorCode, message: string) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}

export function isServiceError(error: unknown, code?: ServiceErrorCode): error is ServiceError {
  return error instanceof ServiceError && (code === undefined || error.code === code);
}
