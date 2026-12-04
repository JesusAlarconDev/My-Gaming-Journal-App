import {
  BOOKMARK_COLORS,
  BOOKMARK_STYLES,
  GAME_STATUSES,
  isLocale,
  type Bookmark,
  type Game,
  type GameDetails,
  type JournalEntry,
  type UserPreferences,
} from '@game-journal/contracts';
import { MOCK_ENTRIES } from './data/entries';
import { MOCK_GAME_DETAILS, MOCK_GAMES } from './data/games';

/** The part of `Storage` the mock needs, so tests can pass a fake one. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'game-journal:v1';
const PROBE_KEY = `${STORAGE_KEY}:probe`;
/**
 * The player's preferences live under their own key, outside the snapshot, so restoring the sample
 * data (which removes the snapshot) keeps them.
 */
export const PREFERENCES_KEY = `${STORAGE_KEY}:preferences`;
const STORAGE_VERSION = 1;

interface Snapshot {
  version: typeof STORAGE_VERSION;
  entries: JournalEntry[];
  customGames: Game[];
  /**
   * The ids of the sample games the player removed. Optional so that what was saved before games
   * could be removed still reads: without it, no sample game is removed.
   */
  removedGameIds?: string[];
  /** Optional for the same reason: what was saved before bookmarks existed still reads. */
  bookmarks?: Bookmark[];
  /** The page of the games added from the catalogue, by their id. */
  gameDetails?: Record<string, GameDetails>;
}

/** What the player removed and could still bring back; it lives only in memory. */
interface TrashedGame {
  game: Game;
  entry?: JournalEntry;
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
    Array.isArray(value.captures)
  );
}

function isGame(value: unknown): value is Game {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.source === 'string' &&
    Array.isArray(value.platforms) &&
    Array.isArray(value.genres)
  );
}

function isBookmark(value: unknown): value is Bookmark {
  return (
    isRecord(value) &&
    typeof value.entryId === 'string' &&
    typeof value.userId === 'string' &&
    typeof value.createdAt === 'string' &&
    BOOKMARK_STYLES.includes(value.style as (typeof BOOKMARK_STYLES)[number]) &&
    BOOKMARK_COLORS.includes(value.color as (typeof BOOKMARK_COLORS)[number])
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
      value.customGames.every(isGame) &&
      (value.removedGameIds === undefined ||
        (Array.isArray(value.removedGameIds) &&
          value.removedGameIds.every((id) => typeof id === 'string'))) &&
      (value.gameDetails === undefined || isRecord(value.gameDetails)) &&
      (value.bookmarks === undefined ||
        (Array.isArray(value.bookmarks) && value.bookmarks.every(isBookmark)))
    ) {
      return value as unknown as Snapshot;
    }
  } catch {
    // Corrupt JSON: start again from the sample data.
  }
  return undefined;
}

/** Reads stored preferences; anything unreadable, or a language that does not exist, is left out. */
function parsePreferences(raw: string | null): UserPreferences {
  if (raw === null) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (isRecord(value) && isLocale(value.locale)) return { locale: value.locale };
  } catch {
    // Corrupt JSON: as if nothing had been chosen.
  }
  return {};
}

export interface MockStore {
  /** Live data: callers must copy it before handing it out (`respond` does). */
  entries(): JournalEntry[];
  /** The sample catalogue followed by the games the player created. */
  games(): Game[];
  addEntry(entry: JournalEntry): void;
  /** Replaces the entry with the same `id`. */
  replaceEntry(entry: JournalEntry): void;
  addGame(game: Game, details?: GameDetails): void;
  /** The page of a catalogue game or a sample one; `undefined` when there is nothing to tell. */
  details(gameId: string): GameDetails | undefined;
  /** Removes an entry and keeps it to restore. False when there is no such entry. */
  removeEntry(id: string): boolean;
  /**
   * Removes a game, sample or created by the player, together with its entry, and keeps both to
   * restore. One save, so either both go or none. False when there is no such game.
   */
  removeGame(id: string): boolean;
  /** The bookmarks whose entry exists. Live data, like `entries`. */
  bookmarks(): Bookmark[];
  addBookmark(bookmark: Bookmark): void;
  /** Replaces the bookmark of the same entry. */
  replaceBookmark(bookmark: Bookmark): void;
  removeBookmark(entryId: string): void;
  /** What `removeEntry` kept, until it is restored or the data is reset. */
  trashedEntry(id: string): JournalEntry | undefined;
  /** What `removeGame` kept, until it is restored or the data is reset. */
  trashedGame(id: string): TrashedGame | undefined;
  /** Puts back an entry that `trashedEntry` returns. The caller has already checked it can go back. */
  restoreEntry(id: string): void;
  /** Puts back a game, and its entry, that `trashedGame` returns. The caller has already checked it. */
  restoreGame(id: string): void;
  /** The player's preferences. Live data, like `entries`. */
  preferences(): UserPreferences;
  setPreferences(preferences: UserPreferences): void;
  /** Back to the sample data; the stored copy is removed. The preferences are kept. */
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
  let removedGameIds: string[] = [];
  let bookmarkList: Bookmark[] = [];
  let addedDetails: Record<string, GameDetails> = {};
  let preferences: UserPreferences = {};
  let persistent = storage !== undefined;
  // Never saved: closing the page makes a removal final.
  const trashedEntries = new Map<string, JournalEntry>();
  const trashedGames = new Map<string, TrashedGame>();

  const loadSamples = () => {
    entries = structuredClone(MOCK_ENTRIES);
    customGames = [];
    removedGameIds = [];
    bookmarkList = [];
    addedDetails = {};
    trashedEntries.clear();
    trashedGames.clear();
  };

  const games = () => [
    ...catalog.filter((game) => !removedGameIds.includes(game.id)),
    ...customGames,
  ];

  // A bookmark never outlives its entry, even in data saved by an older or another tab's version.
  const bookmarks = () =>
    bookmarkList.filter((bookmark) => entries.some((entry) => entry.id === bookmark.entryId));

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
        removedGameIds = stored.removedGameIds ?? [];
        bookmarkList = stored.bookmarks ?? [];
        addedDetails = stored.gameDetails ?? {};
      }
      preferences = parsePreferences(storage.getItem(PREFERENCES_KEY));
    } catch {
      persistent = false;
    }
  }

  const save = () => {
    if (!storage) return;
    try {
      const snapshot: Snapshot = {
        version: STORAGE_VERSION,
        entries,
        customGames,
        removedGameIds,
        bookmarks: bookmarks(),
        gameDetails: addedDetails,
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      persistent = true;
    } catch {
      persistent = false;
    }
  };

  return {
    entries: () => entries,
    games,
    addEntry(entry) {
      entries = [...entries, entry];
      save();
    },
    replaceEntry(entry) {
      entries = entries.map((existing) => (existing.id === entry.id ? entry : existing));
      save();
    },
    details: (gameId) => addedDetails[gameId] ?? MOCK_GAME_DETAILS[gameId],
    addGame(game, details) {
      customGames = [...customGames, game];
      if (details) addedDetails = { ...addedDetails, [game.id]: details };
      save();
    },
    removeEntry(id) {
      const entry = entries.find((existing) => existing.id === id);
      if (!entry) return false;
      entries = entries.filter((existing) => existing.id !== id);
      // The bookmark goes with the entry and is not kept: undoing brings the entry back without it.
      bookmarkList = bookmarkList.filter((bookmark) => bookmark.entryId !== id);
      trashedEntries.set(id, entry);
      save();
      return true;
    },
    removeGame(id) {
      const game = games().find((existing) => existing.id === id);
      if (!game) return false;
      const entry = entries.find((existing) => existing.gameId === id);
      if (catalog.some((sample) => sample.id === id)) removedGameIds = [...removedGameIds, id];
      else customGames = customGames.filter((existing) => existing.id !== id);
      entries = entries.filter((existing) => existing.gameId !== id);
      if (entry) bookmarkList = bookmarkList.filter((bookmark) => bookmark.entryId !== entry.id);
      trashedGames.set(id, entry ? { game, entry } : { game });
      save();
      return true;
    },
    bookmarks,
    addBookmark(bookmark) {
      bookmarkList = [...bookmarks(), bookmark];
      save();
    },
    replaceBookmark(bookmark) {
      bookmarkList = bookmarks().map((existing) =>
        existing.entryId === bookmark.entryId ? bookmark : existing,
      );
      save();
    },
    removeBookmark(entryId) {
      bookmarkList = bookmarks().filter((existing) => existing.entryId !== entryId);
      save();
    },
    trashedEntry: (id) => trashedEntries.get(id),
    trashedGame: (id) => trashedGames.get(id),
    restoreEntry(id) {
      const entry = trashedEntries.get(id);
      if (!entry) return;
      trashedEntries.delete(id);
      entries = [...entries, entry];
      save();
    },
    restoreGame(id) {
      const trashed = trashedGames.get(id);
      if (!trashed) return;
      trashedGames.delete(id);
      if (catalog.some((sample) => sample.id === id)) {
        removedGameIds = removedGameIds.filter((removed) => removed !== id);
      } else {
        customGames = [...customGames, trashed.game];
      }
      if (trashed.entry) entries = [...entries, trashed.entry];
      save();
    },
    preferences: () => preferences,
    setPreferences(next) {
      preferences = next;
      if (!storage) return;
      try {
        storage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
        persistent = true;
      } catch {
        persistent = false;
      }
    },
    reset() {
      // The preferences are not sample data: they stay, in memory and in storage.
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
