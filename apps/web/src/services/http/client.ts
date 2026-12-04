import { API_ERROR_CODES, type ApiErrorBody, type ApiErrorCode } from '@game-journal/contracts';
import { ServiceError } from '../errors';
import type { Session } from './session';

export type Fetch = typeof fetch;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ClientOptions {
  /** Where the API lives, e.g. `/api/v1`, without a trailing slash. */
  baseUrl: string;
  fetch: Fetch;
  /** Sends its access token and renews it when the API says it expired. */
  session?: Session;
}

/**
 * Sends one request to the API and answers what it returned, or the reason as a `ServiceError`. A
 * `Blob` body is sent as a file; anything else as JSON.
 */
export type Request = <T>(method: Method, path: string, body?: unknown) => Promise<T>;

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    API_ERROR_CODES.includes(error.code as ApiErrorCode) &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * What a failed response means. The API always answers its errors with `{ error: { code, message } }`;
 * anything else did not come from it. A 5xx like that is the dev server's proxy saying the API is
 * not there, so it counts as not reaching the server.
 */
async function toServiceError(response: Response): Promise<ServiceError> {
  const body = await readJson(response);
  if (isApiErrorBody(body)) {
    return new ServiceError(body.error.code, body.error.message, body.error.details);
  }
  return response.status >= 500
    ? new ServiceError('network', `The server could not be reached (${response.status})`)
    : new ServiceError('internal', `Unexpected answer from the server (${response.status})`);
}

/** Renewing the session cannot itself be renewed. */
export const REFRESH_PATH = '/auth/refresh';

export function createClient({ baseUrl, fetch, session }: ClientOptions): Request {
  const send = async (method: Method, path: string, body: unknown): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const init: RequestInit = { method, headers };
    // A file travels as it is, with its own type; anything else as JSON.
    if (body instanceof Blob) {
      headers['Content-Type'] = body.type;
      init.body = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const token = session?.token();
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(`${baseUrl}${path}`, init);
    } catch {
      throw new ServiceError('network', 'The server could not be reached');
    }
  };

  return async <T>(method: Method, path: string, body?: unknown): Promise<T> => {
    let response = await send(method, path, body);

    if (!response.ok) {
      const error = await toServiceError(response);
      // The access token expired (or there was none yet): renew it once and try again. If renewing
      // fails, that is the answer.
      if (!session || error.code !== 'unauthorized' || path === REFRESH_PATH) throw error;
      await session.renew();
      response = await send(method, path, body);
      if (!response.ok) throw await toServiceError(response);
    }

    if (response.status === 204) return undefined as T;
    const data = await readJson(response);
    // Not JSON: something other than the API answered (the app's own page, if the proxy is missing).
    if (data === undefined) {
      throw new ServiceError('internal', `Unexpected answer from the server (${response.status})`);
    }
    return data as T;
  };
}
