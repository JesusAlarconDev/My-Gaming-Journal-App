import { useLibrary } from './useLibrary';

/** The game with that id and its entry, from the library; `undefined` once loaded means there is none. */
export function useGameDetail(gameId: string | undefined) {
  const library = useLibrary();
  if (library.status !== 'success') return library;
  const item = gameId ? library.data.collection.find(({ game }) => game.id === gameId) : undefined;
  return { ...library, item };
}
