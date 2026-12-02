import { useCallback, useRef, useState } from 'react';
import { services } from '@/services';
import { isServiceError } from '@/services/errors';

/**
 * Adds catalogue games to the collection, one at a time. `add` answers the game's id in the
 * collection, also when it was already there (added in another tab); `undefined` when another
 * addition is still running. Other failures are thrown.
 */
export function useAddToCollection() {
  const [adding, setAdding] = useState<number>();
  const running = useRef(false);

  const add = useCallback(async (igdbId: number): Promise<string | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setAdding(igdbId);
    try {
      return (await services.games.addFromCatalog(igdbId)).id;
    } catch (error) {
      if (isServiceError(error, 'duplicate_game')) {
        const games = await services.games.listGames();
        const mine = games.find((game) => game.igdbId === igdbId);
        if (mine) return mine.id;
      }
      throw error;
    } finally {
      running.current = false;
      setAdding(undefined);
    }
  }, []);

  /** `adding` is the catalogue id being added right now. */
  return { add, adding };
}
