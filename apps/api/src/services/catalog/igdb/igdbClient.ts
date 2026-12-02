import { ProviderUnavailableError } from '../provider';
import type { RequestQueue } from './requestQueue';
import type { TwitchToken } from './twitchToken';

const BASE_URL = 'https://api.igdb.com/v4';

export interface IgdbClientOptions {
  clientId: string;
  token: TwitchToken;
  queue: RequestQueue;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface IgdbClient {
  /** Sends an Apicalypse query and returns the rows. Any failure is `ProviderUnavailableError`. */
  post(endpoint: string, query: string): Promise<unknown[]>;
}

export function createIgdbClient({
  clientId,
  token,
  queue,
  fetch: send = fetch,
  timeoutMs = 8000,
}: IgdbClientOptions): IgdbClient {
  const attempt = async (endpoint: string, query: string) => {
    const accessToken = await token.get();
    return queue(async () => {
      try {
        const response = await send(`${BASE_URL}/${endpoint}`, {
          method: 'POST',
          headers: {
            'Client-ID': clientId,
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
          },
          body: query,
          signal: AbortSignal.timeout(timeoutMs),
        });
        const body: unknown = response.ok ? await response.json() : undefined;
        return { status: response.status, body, accessToken };
      } catch {
        throw new ProviderUnavailableError(`IGDB could not be reached (${endpoint})`);
      }
    });
  };

  return {
    async post(endpoint, query) {
      let answer = await attempt(endpoint, query);
      if (answer.status === 401) {
        // Revoked or expired early: one new token and one more try.
        token.invalidate(answer.accessToken);
        answer = await attempt(endpoint, query);
      }
      if (!Array.isArray(answer.body)) {
        throw new ProviderUnavailableError(`IGDB answered ${answer.status} (${endpoint})`);
      }
      return answer.body as unknown[];
    },
  };
}
