import type { ApiErrorCode, ApiErrorDetail } from '@game-journal/contracts';

/**
 * The codes the API answers with (`internal` when it fails on its side), plus `network` when the
 * request never reaches it.
 */
export type ServiceErrorCode = ApiErrorCode | 'network';

/** What a service raises for a problem the caller can recognise, so views never parse messages. */
export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  /** The fields that failed, when the API says (only with `invalid`). */
  readonly details?: ApiErrorDetail[];

  constructor(code: ServiceErrorCode, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    if (details) this.details = details;
  }
}

export function isServiceError(error: unknown, code?: ServiceErrorCode): error is ServiceError {
  return error instanceof ServiceError && (code === undefined || error.code === code);
}
