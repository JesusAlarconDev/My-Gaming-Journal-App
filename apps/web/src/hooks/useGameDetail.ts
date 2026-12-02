import { useCallback } from 'react';
import type { GameWithDetails } from '@game-journal/contracts';
import type { CollectionItem } from '@/lib/library';
import { services } from '@/services';
import { useAsync } from './useAsync';
import { loadLibrary } from './useLibrary';

/** A game of the collection with its page, and its entry when it has one. */
export type GameDetailItem = CollectionItem & { game: GameWithDetails };

/**
 * The game with that id, its page and its entry; once loaded, an `undefined` item means there is no
 * such game. The page is asked apart from the list, which is when an old copy is brought up to date.
 */
export function useGameDetail(gameId: string | undefined) {
  const load = useCallback(async (): Promise<GameDetailItem | undefined> => {
    const [library, game] = await Promise.all([
      loadLibrary(),
      gameId ? services.games.getGame(gameId) : undefined,
    ]);
    const item = library.collection.find((candidate) => candidate.game.id === gameId);
    return item && game ? { ...item, game } : undefined;
  }, [gameId]);
  const state = useAsync(load);
  return state.status === 'success' ? { ...state, item: state.data } : state;
}
