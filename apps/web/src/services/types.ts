import type {
  Bookmark,
  BookmarkLook,
  Game,
  JournalEntry,
  JournalEntryInput,
  User,
  UserPreferences,
} from '@game-journal/contracts';

export interface GameService {
  /** The catalogue followed by the games the player created. */
  listGames(): Promise<Game[]>;
  getGame(id: string): Promise<Game | undefined>;
  /**
   * Creates a game with that title. If a game already has it (ignoring case, accents and extra
   * spaces) that game is returned and nothing is created.
   */
  createGame(title: string): Promise<Game>;
  /**
   * Removes a game, from the catalogue or created by the player, together with its entry if it has
   * one, as a single operation. Raises `not_found` for an unknown game.
   */
  deleteGame(id: string): Promise<void>;
  /**
   * Brings back a game removed with `deleteGame`, and its entry, exactly as they were. Raises
   * `not_found` when there is nothing to restore and `duplicate_game` when a game with the same
   * title exists by now.
   */
  restoreGame(id: string): Promise<Game>;
}

export interface JournalService {
  /** Entries sorted by `loggedAt`, newest first. */
  listEntries(): Promise<JournalEntry[]>;
  /**
   * Creates the entry of a game. Raises a `ServiceError` with `duplicate_entry` when the player
   * already has one for that game, `not_found` for an unknown game and `invalid` for data that
   * breaks the model.
   */
  createEntry(input: JournalEntryInput): Promise<JournalEntry>;
  /**
   * Replaces what the player wrote in an entry. The `id`, the game, the logged date and the
   * images stay as they were. Raises `not_found` for an unknown entry and `invalid` for bad data.
   */
  updateEntry(id: string, input: Omit<JournalEntryInput, 'gameId'>): Promise<JournalEntry>;
  /** Removes an entry; its game stays. Raises `not_found` for an unknown entry. */
  deleteEntry(id: string): Promise<void>;
  /**
   * Brings back an entry removed with `deleteEntry`, exactly as it was (same id, same logged date).
   * Raises `not_found` when there is nothing to restore or its game no longer exists, and
   * `duplicate_entry` when the game has another entry by now.
   */
  restoreEntry(id: string): Promise<JournalEntry>;
}

export interface BookmarkService {
  /** The bookmarks whose entry still exists, in no particular order: the book decides it. */
  listBookmarks(): Promise<Bookmark[]>;
  /**
   * Puts a bookmark on an entry. Raises `not_found` for an unknown entry, `duplicate_bookmark` when
   * it already has one, `bookmark_limit` when there are `BOOKMARK_LIMIT` bookmarks already, and
   * `invalid` for an unknown style or colour.
   */
  addBookmark(entryId: string, look: BookmarkLook): Promise<Bookmark>;
  /** Changes its style and colour. Raises `not_found` when the entry has no bookmark and `invalid` as above. */
  updateBookmark(entryId: string, look: BookmarkLook): Promise<Bookmark>;
  /** Raises `not_found` when the entry has no bookmark. */
  removeBookmark(entryId: string): Promise<void>;
}

export interface UserService {
  getCurrentUser(): Promise<User>;
  /**
   * Merges `changes` into the player's preferences and returns the updated user. Rejects with
   * `invalid` when a value is not allowed (a language that does not exist).
   */
  updatePreferences(changes: UserPreferences): Promise<User>;
}

/** Only the mock has this: the real API will not offer to restore sample data. */
export interface SandboxService {
  /** `persistent` is false when changes will not survive closing the page. */
  getStatus(): Promise<{ persistent: boolean }>;
  /** Removes everything the player created or edited and goes back to the sample data. */
  resetSampleData(): Promise<void>;
}

export interface Services {
  games: GameService;
  journal: JournalService;
  bookmarks: BookmarkService;
  users: UserService;
  sandbox: SandboxService;
}
