/** Every code the API answers an error with. The first six are the ones the mock already uses. */
export const API_ERROR_CODES = [
  'invalid',
  'not_found',
  'duplicate_entry',
  'duplicate_game',
  'duplicate_bookmark',
  'bookmark_limit',
  'internal',
  'unauthorized',
  'invalid_credentials',
  'email_taken',
  'rate_limited',
  'provider_unavailable',
  'image_too_large',
  'unsupported_image',
  'storage_unavailable',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** One field that failed validation, as a dotted path (`categoryRatings.music`). */
export interface ApiErrorDetail {
  field: string;
  message: string;
}

/** The body of every error response. `details` only comes with validation errors. */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  };
}
