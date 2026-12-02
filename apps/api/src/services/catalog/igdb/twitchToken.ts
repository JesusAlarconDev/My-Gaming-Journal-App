import { z } from 'zod';
import { ProviderUnavailableError } from '../provider';

const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';

/** A token this close to expiring is renewed instead of used. */
const RENEW_BEFORE_MS = 60_000;

const tokenResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
});

export interface TwitchTokenOptions {
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface TwitchToken {
  get(): Promise<string>;
  /** Forgets that token, which IGDB rejected. A newer one is kept. */
  invalidate(token: string): void;
}

/**
 * The application token that IGDB asks for (OAuth2 client credentials). It lives only in memory,
 * and requests that need a new one at the same time share a single call to Twitch.
 */
export function createTwitchToken({
  clientId,
  clientSecret,
  fetch: send = fetch,
  timeoutMs = 8000,
}: TwitchTokenOptions): TwitchToken {
  let current: { value: string; expiresAt: number } | undefined;
  let pending: Promise<string> | undefined;

  const request = async (): Promise<string> => {
    let response: Response;
    let body: unknown;
    try {
      response = await send(TOKEN_URL, {
        method: 'POST',
        // In the body, not in the address, so the secret cannot end up in a log of URLs.
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'client_credentials',
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      body = response.ok ? await response.json() : undefined;
    } catch {
      throw new ProviderUnavailableError('Twitch could not be reached for a token');
    }
    const parsed = tokenResponse.safeParse(body);
    if (!parsed.success) {
      throw new ProviderUnavailableError(`Twitch did not give a token (${response.status})`);
    }
    current = {
      value: parsed.data.access_token,
      expiresAt: Date.now() + parsed.data.expires_in * 1000,
    };
    return current.value;
  };

  return {
    get() {
      if (current && Date.now() < current.expiresAt - RENEW_BEFORE_MS) {
        return Promise.resolve(current.value);
      }
      pending ??= request().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    invalidate(token) {
      if (current?.value === token) current = undefined;
    },
  };
}
