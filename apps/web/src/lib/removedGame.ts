/** A game just removed from its own page: what the Collection needs to offer "Deshacer". */
export interface RemovedGame {
  gameId: string;
  title: string;
  hadEntry: boolean;
}

const KEY = 'removedGame';

/** The navigation state that tells the Collection a game was removed from its page. */
export function removedGameState(removed: RemovedGame): Record<string, unknown> {
  return { [KEY]: { gameId: removed.gameId, title: removed.title, hadEntry: removed.hadEntry } };
}

/** Reads it back; anything unexpected is simply "nothing was removed". */
export function readRemovedGame(state: unknown): RemovedGame | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const value = (state as Record<string, unknown>)[KEY];
  if (typeof value !== 'object' || value === null) return undefined;
  const { gameId, title, hadEntry } = value as Record<string, unknown>;
  if (typeof gameId !== 'string' || gameId === '') return undefined;
  if (typeof title !== 'string' || typeof hadEntry !== 'boolean') return undefined;
  return { gameId, title, hadEntry };
}
