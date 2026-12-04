import type { ApiErrorCode, ApiErrorDetail } from '@game-journal/contracts';

/** The HTTP status of each error code (ADR-003 §5). */
export const ERROR_STATUS: Record<ApiErrorCode, number> = {
  invalid: 400,
  not_found: 404,
  duplicate_entry: 409,
  duplicate_game: 409,
  duplicate_bookmark: 409,
  bookmark_limit: 409,
  internal: 500,
  unauthorized: 401,
  invalid_credentials: 401,
  email_taken: 409,
  rate_limited: 429,
  provider_unavailable: 503,
  image_too_large: 413,
  unsupported_image: 415,
  storage_unavailable: 503,
};

/** An error the API answers with on purpose. Services throw it; `errorHandler` turns it into a response. */
export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: ApiErrorDetail[],
    status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status ?? ERROR_STATUS[code];
  }
}
