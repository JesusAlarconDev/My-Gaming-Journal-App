import type { CatalogGame, CatalogSearchHit } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { GameModel } from '../models/Game.model';
import { fromCatalog } from './catalog/fromCatalog';
import type { GameCatalogProvider } from './catalog/provider';

/** The ids of the player's live games for those catalogue ids, in one query. */
async function collectionIds(userId: string, igdbIds: number[]): Promise<Map<number, string>> {
  const docs = await GameModel.find(
    { userId, deletedAt: null, igdbId: { $in: igdbIds } },
    { igdbId: 1 },
  ).lean();
  return new Map(docs.map((doc) => [doc.igdbId!, doc._id.toString()]));
}

function marked<T extends { igdbId: number }>(
  game: T,
  owned: Map<number, string>,
): T & { collectionGameId?: string } {
  const collectionGameId = owned.get(game.igdbId);
  return collectionGameId ? { ...game, collectionGameId } : game;
}

/** Searches the catalogue, saying which results are already in the player's collection. */
export async function searchCatalog(
  catalog: GameCatalogProvider,
  userId: string,
  text: string,
): Promise<CatalogSearchHit[]> {
  const hits = await fromCatalog(() => catalog.search(text));
  const owned = await collectionIds(
    userId,
    hits.map((hit) => hit.igdbId),
  );
  return hits.map((hit) => marked(hit, owned));
}

export async function getCatalogGame(
  catalog: GameCatalogProvider,
  userId: string,
  igdbId: number,
): Promise<CatalogGame> {
  const game = await fromCatalog(() => catalog.getGame(igdbId));
  if (!game) throw new ApiError('not_found', `The catalogue has no game ${igdbId}`);
  return marked(game, await collectionIds(userId, [igdbId]));
}
