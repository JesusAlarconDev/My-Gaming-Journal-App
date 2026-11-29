import type { AuthResponse } from '@game-journal/contracts';
import { isServiceError } from '../errors';

/**
 * The access token, kept only in this closure: never in `localStorage`, `sessionStorage` or a
 * cookie JavaScript can read, so a script injected in the page has nowhere to find it (ADR-004).
 * The refresh token lives in an `HttpOnly` cookie the browser sends by itself.
 */
export interface Session {
  token(): string | undefined;
  setToken(token: string | undefined): void;
  /**
   * Gets a new access token with the refresh cookie. Calls made while one renewal is under way
   * wait for that same one, so several requests failing at once renew only once.
   */
  renew(): Promise<AuthResponse>;
  onExpired(listener: () => void): () => void;
}

export function createSession(refresh: () => Promise<AuthResponse>): Session {
  let accessToken: string | undefined;
  let renewal: Promise<AuthResponse> | undefined;
  const listeners = new Set<() => void>();

  return {
    token: () => accessToken,
    setToken: (token) => {
      accessToken = token;
    },
    renew: () => {
      renewal ??= refresh()
        .then(
          (answer) => {
            accessToken = answer.accessToken;
            return answer;
          },
          (error: unknown) => {
            // Without the network nobody knows whether the session ended: the view shows its
            // connection error and the next request tries again.
            if (isServiceError(error, 'unauthorized')) {
              accessToken = undefined;
              for (const listener of [...listeners]) listener();
            }
            throw error;
          },
        )
        .finally(() => {
          renewal = undefined;
        });
      return renewal;
    },
    onExpired: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
