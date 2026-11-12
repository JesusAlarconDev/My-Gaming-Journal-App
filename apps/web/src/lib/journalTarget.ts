/** What the Collection asks of `/journal` through the navigation state. */
export type JournalTarget =
  /** Write the entry of this game: the book opens on the new page with the game chosen. */
  | { kind: 'new'; gameId: string }
  /** Read or edit the entry this game already has: the book opens on it. */
  | { kind: 'open'; gameId: string };

const NEW_KEY = 'newEntryGameId';
const OPEN_KEY = 'openEntryGameId';

/** The navigation state that carries `target`, for `<Link state={...}>`. */
export function journalTargetState(target: JournalTarget): Record<string, string> {
  return target.kind === 'new' ? { [NEW_KEY]: target.gameId } : { [OPEN_KEY]: target.gameId };
}

function textAt(state: object, key: string): string | undefined {
  const value = (state as Record<string, unknown>)[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** Reads the target out of a navigation state; anything unexpected is simply "no target". */
export function readJournalTarget(state: unknown): JournalTarget | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const newGameId = textAt(state, NEW_KEY);
  if (newGameId) return { kind: 'new', gameId: newGameId };
  const openGameId = textAt(state, OPEN_KEY);
  if (openGameId) return { kind: 'open', gameId: openGameId };
  return undefined;
}
