import { GAME_STATUSES, type Game, type JournalEntry } from '@game-journal/contracts';
import { MOCK_ENTRIES } from './data/entries';
import { MOCK_GAMES } from './data/games';

/** The part of `Storage` the mock needs, so tests can pass a fake one. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'game-journal:v1';
const PROBE_KEY = `${STORAGE_KEY}:probe`;
const STORAGE_VERSION = 1;

interface Snapshot {
  version: typeof STORAGE_VERSION;
  entries: JournalEntry[];
  customGames: Game[];
}

/** The browser's `localStorage`, or `undefined` where it does not exist or refuses access. */
export function browserStorage(): StorageLike | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEntry(value: unknown): value is JournalEntry {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.userId === 'string' &&
    typeof value.gameId === 'string' &&
    typeof value.loggedAt === 'string' &&
    GAME_STATUSES.includes(value.status as (typeof GAME_STATUSES)[number]) &&
    Array.isArray(value.images)
  );
}

function isGame(value: unknown): value is Game {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    Array.isArray(value.platforms) &&
    Array.isArray(value.genres)
  );
}

/** Reads a stored snapshot; anything unreadable, of another version or with the wrong shape is ignored. */
function parseSnapshot(raw: string | null): Snapshot | undefined {
  if (raw === null) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      isRecord(value) &&
      value.version === STORAGE_VERSION &&
      Array.isArray(value.entries) &&
      value.entries.every(isEntry) &&
      Array.isArray(value.customGames) &&
      value.customGames.every(isGame)
    ) {
      return value as unknown as Snapshot;
    }
  } catch {
    // Corrupt JSON: start again from the sample data.
  }
  return undefined;
}

export interface MockStore {
  /** Live data: callers must copy it before handing it out (`respond` does). */
  entries(): JournalEntry[];
  /** The sample catalogue followed by the games the player created. */
  games(): Game[];
  addEntry(entry: JournalEntry): void;
  /** Replaces the entry with the same `id`. */
  replaceEntry(entry: JournalEntry): void;
  addGame(game: Game): void;
  /** Back to the sample data; the stored copy is removed. */
  reset(): void;
  /** False when changes cannot be kept after the page closes (no storage, full, blocked…). */
  persistent(): boolean;
}

/**
 * The data behind the mock services: the sample data plus what the player created or edited.
 * Each store starts from its own copy of the sample data and never changes `MOCK_ENTRIES` or
 * `MOCK_GAMES`. With a `storage` the changes are saved as one snapshot and read back on creation;
 * every storage access is guarded, so a failing storage only makes `persistent()` false.
 */
export function createStore(storage: StorageLike | undefined): MockStore {
  const catalog = structuredClone(MOCK_GAMES);
  let entries: JournalEntry[] = [];
  let customGames: Game[] = [];
  let persistent = storage !== undefined;

  const loadSamples = () => {
    entries = structuredClone(MOCK_ENTRIES);
    customGames = [];
  };

  loadSamples();
  if (storage) {
    try {
      // Some browsers only fail when writing (e.g. blocked site data), so probe it up front.
      storage.setItem(PROBE_KEY, '1');
      storage.removeItem(PROBE_KEY);
      const stored = parseSnapshot(storage.getItem(STORAGE_KEY));
      if (stored) {
        entries = stored.entries;
        customGames = stored.customGames;
      }
    } catch {
      persistent = false;
    }
  }

  const save = () => {
    if (!storage) return;
    try {
      const snapshot: Snapshot = { version: STORAGE_VERSION, entries, customGames };
      storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      persistent = true;
    } catch {
      persistent = false;
    }
  };

  return {
    entries: () => entries,
    games: () => [...catalog, ...customGames],
    addEntry(entry) {
      entries = [...entries, entry];
      save();
    },
    replaceEntry(entry) {
      entries = entries.map((existing) => (existing.id === entry.id ? entry : existing));
      save();
    },
    addGame(game) {
      customGames = [...customGames, game];
      save();
    },
    reset() {
      loadSamples();
      if (!storage) return;
      try {
        storage.removeItem(STORAGE_KEY);
        persistent = true;
      } catch {
        persistent = false;
      }
    },
    persistent: () => persistent,
  };
}
