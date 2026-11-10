import type { Game, JournalEntry, JournalEntryInput, User } from '@game-journal/contracts';

export interface GameService {
  /** The catalogue followed by the games the player created. */
  listGames(): Promise<Game[]>;
  getGame(id: string): Promise<Game | undefined>;
  /**
   * Creates a game with that title. If a game already has it (ignoring case, accents and extra
   * spaces) that game is returned and nothing is created.
   */
  createGame(title: string): Promise<Game>;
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
}

export interface UserService {
  getCurrentUser(): Promise<User>;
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
  users: UserService;
  sandbox: SandboxService;
}
