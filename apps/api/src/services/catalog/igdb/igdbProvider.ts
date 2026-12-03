import type { GameCatalogProvider } from '../provider';
import { createIgdbClient } from './igdbClient';
import { isVideoGame, toCatalogGame, toSearchHits } from './mapping';
import { gameQuery, searchQuery, timeToBeatQuery } from './queries';
import { createRequestQueue } from './requestQueue';
import { createTwitchToken } from './twitchToken';

export interface IgdbProviderOptions {
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
}

export function createIgdbProvider({
  clientId,
  clientSecret,
  fetch: send,
}: IgdbProviderOptions): GameCatalogProvider {
  const options = send ? { fetch: send } : {};
  const client = createIgdbClient({
    clientId,
    token: createTwitchToken({ clientId, clientSecret, ...options }),
    queue: createRequestQueue(),
    ...options,
  });

  return {
    async search(text) {
      return toSearchHits(await client.post('games', searchQuery(text)));
    },
    async getGame(igdbId) {
      const [games, times] = await Promise.all([
        client.post('games', gameQuery(igdbId)),
        client.post('game_time_to_beats', timeToBeatQuery(igdbId)),
      ]);
      return isVideoGame(games[0]) ? toCatalogGame(games[0], times[0]) : undefined;
    },
  };
}
