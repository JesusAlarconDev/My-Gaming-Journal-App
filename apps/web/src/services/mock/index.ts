import {
  BOOKMARK_COLORS,
  BOOKMARK_LIMIT,
  BOOKMARK_STYLES,
  CAPTURE_MAX_BYTES,
  CAPTURE_TYPES,
  CATALOG_QUERY_MAX,
  CATALOG_QUERY_MIN,
  TITLE_MAX,
  cleanCatalogQuery,
  cleanTitle,
  emptyGameDetails,
  isLocale,
  isValidEmail,
  normalizeEmail,
  normalizeTitle,
  passwordProblems,
  type Bookmark,
  type BookmarkLook,
  type CatalogGame,
  type CaptureType,
  type CatalogSearchHit,
  type EntryCapture,
  type Game,
  type JournalEntry,
  type JournalEntryInput,
  type User,
  type UserPreferences,
} from '@game-journal/contracts';
import { validateEntryInput } from '@/lib/entryInput';
import { ServiceError } from '../errors';
import type { Services } from '../types';
import { MOCK_CATALOG } from './data/catalog';
import { MOCK_PASSWORD, MOCK_USER } from './data/users';
import { perform } from './delay';
import { newId } from './ids';
import { browserStorage, createStore, type StorageLike } from './store';

interface MockServicesOptions {
  /** Simulated latency of every call. */
  delayMs?: number;
  /**
   * Where changes are kept. By default the browser's `localStorage`; pass `null` to keep them only
   * in memory, or a fake storage in tests.
   */
  storage?: StorageLike | null;
}

type WrittenFields = Omit<JournalEntryInput, 'gameId'>;

/** The fields the player wrote, without the ones left empty, so a cleared field really disappears. */
function writtenFields(input: WrittenFields): WrittenFields {
  const fields: WrittenFields = { status: input.status };
  if (input.rating !== undefined) fields.rating = input.rating;
  if (input.review) fields.review = input.review;
  if (input.likedText) fields.likedText = input.likedText;
  if (input.dislikedText) fields.dislikedText = input.dislikedText;
  if (input.categoryRatings && Object.keys(input.categoryRatings).length > 0) {
    fields.categoryRatings = { ...input.categoryRatings };
  }
  if (input.startedAt) fields.startedAt = input.startedAt;
  if (input.completedAt) fields.completedAt = input.completedAt;
  if (input.playtimeMinutes !== undefined) fields.playtimeMinutes = input.playtimeMinutes;
  return fields;
}

function assertValid(input: JournalEntryInput): void {
  const problems = validateEntryInput(input);
  if (problems.length > 0) throw new ServiceError('invalid', problems.join('; '));
}

/** What a search says of a game: its page without the genres and details. */
function toHit(game: CatalogGame): CatalogSearchHit {
  const { igdbId, title, coverUrl, releaseYear, releaseDate, platforms } = game;
  return {
    igdbId,
    title,
    platforms,
    ...(coverUrl ? { coverUrl } : {}),
    ...(releaseYear ? { releaseYear } : {}),
    ...(releaseDate ? { releaseDate } : {}),
  };
}

/** Only the known preferences, so nothing else the caller sent ends up stored. */
function validPreferences(changes: UserPreferences): UserPreferences {
  const valid: UserPreferences = {};
  if ('locale' in changes) {
    if (!isLocale(changes.locale)) throw new ServiceError('invalid', 'Unknown language');
    valid.locale = changes.locale;
  }
  return valid;
}

/** Only the look, so nothing else the caller sent ends up stored. */
function validLook(look: BookmarkLook): BookmarkLook {
  if (!BOOKMARK_STYLES.includes(look.style) || !BOOKMARK_COLORS.includes(look.color)) {
    throw new ServiceError('invalid', 'Unknown bookmark style or colour');
  }
  return { style: look.style, color: look.color };
}

/** The mock services, plus going back to the sample data, which only tests need. */
export type MockServices = Services & {
  /**
   * Removes everything the player created or edited and goes back to the sample data, right away
   * (without the simulated delay).
   */
  resetSampleData(): Promise<void>;
  /** Ends the session as if it could not be renewed, and tells whoever listens. */
  expireSession(): void;
  /** While true, the catalogue does not answer. `resetSampleData` brings it back. */
  failCatalog(down: boolean): void;
  /** While true, no capture can be uploaded. `resetSampleData` brings it back. */
  failCaptures(down: boolean): void;
};

export function createMockServices({
  delayMs = 0,
  storage,
}: MockServicesOptions = {}): MockServices {
  const store = createStore(storage === null ? undefined : (storage ?? browserStorage()));
  const currentUser = (): User => ({ ...MOCK_USER, preferences: store.preferences() });

  // Tests start signed in as the sample player, so views work as they always did.
  let signedIn: 'mock' | User | undefined = 'mock';
  let password = MOCK_PASSWORD;
  const expiredListeners = new Set<() => void>();
  const sessionUser = (): User | undefined => (signedIn === 'mock' ? currentUser() : signedIn);

  let catalogDown = false;
  const failCatalog = (down: boolean) => {
    catalogDown = down;
  };
  const askCatalog = () => {
    if (catalogDown) {
      throw new ServiceError('provider_unavailable', 'The game catalogue is not answering');
    }
    return MOCK_CATALOG;
  };
  const owned = (igdbId: number): Game | undefined =>
    store.games().find((game) => game.igdbId === igdbId);
  const marked = <T extends { igdbId: number }>(game: T): T & { collectionGameId?: string } => {
    const mine = owned(game.igdbId);
    return mine ? { ...game, collectionGameId: mine.id } : game;
  };
  const ownGame = (title: string): Game | undefined =>
    store
      .games()
      .find(
        (game) => game.source === 'custom' && normalizeTitle(game.title) === normalizeTitle(title),
      );

  /** The catalogue game as it would be in the collection; nothing is stored yet. */
  const fromCatalog = (igdbId: number) => {
    const found = askCatalog().find((game) => game.igdbId === igdbId);
    if (!found) throw new ServiceError('not_found', `The catalogue has no game ${igdbId}`);
    const { details, ...summary } = found;
    const game: Game = { ...summary, id: newId('game-igdb'), source: 'igdb' };
    return { game, details };
  };

  // Uploaded and not (or no longer) part of an entry. Never saved: closing the page forgets them.
  const looseCaptures = new Map<string, EntryCapture>();
  let capturesDown = false;
  const failCaptures = (down: boolean) => {
    capturesDown = down;
  };

  /**
   * The captures an entry would keep with these ids: loose ones or its own, in the order asked.
   * Nothing changes yet, so a refused save leaves everything as it was.
   */
  const pickCaptures = (ids: readonly string[], own: readonly EntryCapture[] = []) => {
    const available = new Map(own.map((capture) => [capture.id, capture]));
    for (const [captureId, capture] of looseCaptures) available.set(captureId, capture);
    const missing = ids.flatMap((captureId, index) =>
      available.has(captureId)
        ? []
        : [{ field: `captureIds.${index}`, message: 'This capture is not available' }],
    );
    if (missing.length > 0) {
      throw new ServiceError('invalid', 'Some captures are not available', missing);
    }
    return ids.map((captureId) => available.get(captureId)!);
  };
  /** Once saved: the ones kept are no longer loose, and the ones left out are. */
  const keepCaptures = (kept: readonly EntryCapture[], before: readonly EntryCapture[] = []) => {
    for (const capture of before) looseCaptures.set(capture.id, capture);
    for (const capture of kept) looseCaptures.delete(capture.id);
  };

  const newEntry = (gameId: string, fields: WrittenFields): JournalEntry => ({
    id: newId('entry'),
    userId: MOCK_USER.id,
    gameId,
    ...writtenFields(fields),
    loggedAt: new Date().toISOString(),
    captures: pickCaptures(fields.captureIds ?? []),
  });
  const hasEntry = (gameId: string) =>
    store.entries().some((entry) => entry.userId === MOCK_USER.id && entry.gameId === gameId);
  const duplicateEntry = () =>
    new ServiceError('duplicate_entry', 'There is already an entry for this game');

  const resetSampleData = async () => {
    store.reset();
    catalogDown = false;
    capturesDown = false;
    looseCaptures.clear();
    signedIn = 'mock';
    password = MOCK_PASSWORD;
  };
  const expireSession = () => {
    signedIn = undefined;
    for (const listener of [...expiredListeners]) listener();
  };

  return {
    captures: {
      upload: (image) =>
        perform((): EntryCapture => {
          if (capturesDown) {
            throw new ServiceError('storage_unavailable', 'The pictures cannot be kept now');
          }
          // Like the API by type and size; the mock does not read the picture.
          if (!CAPTURE_TYPES.includes(image.type as CaptureType)) {
            throw new ServiceError('unsupported_image', 'Not a JPEG, PNG or WebP picture');
          }
          if (image.size > CAPTURE_MAX_BYTES) {
            throw new ServiceError('image_too_large', 'The picture weighs more than 10 MB');
          }
          const captureId = newId('capture');
          const url = `/mock/captures/stardew-1.svg?upload=${captureId}`;
          const capture = { id: captureId, url, thumbUrl: url };
          looseCaptures.set(captureId, capture);
          return capture;
        }, delayMs),
    },
    catalog: {
      search: (text) =>
        perform(() => {
          const clean = cleanCatalogQuery(text);
          if (clean.length < CATALOG_QUERY_MIN || clean.length > CATALOG_QUERY_MAX) {
            throw new ServiceError('invalid', 'The search is too short or too long');
          }
          const needle = normalizeTitle(clean);
          return askCatalog()
            .filter((game) => normalizeTitle(game.title).includes(needle))
            .map((game) => marked(toHit(game)));
        }, delayMs),
      getGame: (igdbId) =>
        perform(() => {
          const found = askCatalog().find((game) => game.igdbId === igdbId);
          return found ? marked(found) : undefined;
        }, delayMs),
    },
    games: {
      listGames: () => perform(() => store.games(), delayMs),
      getGame: (id) =>
        perform(() => {
          const game = store.games().find((candidate) => candidate.id === id);
          return game && { ...game, details: store.details(id) ?? emptyGameDetails() };
        }, delayMs),
      addFromCatalog: (igdbId) =>
        perform((): Game => {
          if (owned(igdbId)) {
            throw new ServiceError('duplicate_game', 'The game is already in the collection');
          }
          const { game, details } = fromCatalog(igdbId);
          store.addGame(game, details);
          return game;
        }, delayMs),
      createGame: (title) =>
        perform((): Game => {
          const clean = cleanTitle(title);
          if (clean === '') throw new ServiceError('invalid', 'The title is empty');
          if (clean.length > TITLE_MAX) throw new ServiceError('invalid', 'The title is too long');
          const existing = ownGame(clean);
          if (existing) return existing;
          const game: Game = {
            id: newId('game-custom'),
            title: clean,
            source: 'custom',
            platforms: [],
            genres: [],
          };
          store.addGame(game);
          return game;
        }, delayMs),
      deleteGame: (id) =>
        perform(() => {
          if (!store.removeGame(id)) throw new ServiceError('not_found', `There is no game ${id}`);
        }, delayMs),
      restoreGame: (id) =>
        perform((): Game => {
          const trashed = store.trashedGame(id);
          if (!trashed)
            throw new ServiceError('not_found', `There is nothing to restore for ${id}`);
          const { igdbId, title } = trashed.game;
          if (igdbId ? owned(igdbId) : ownGame(title)) {
            throw new ServiceError('duplicate_game', 'There is already a game in its place');
          }
          store.restoreGame(id);
          return trashed.game;
        }, delayMs),
    },
    journal: {
      listEntries: () =>
        perform(
          () => [...store.entries()].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)),
          delayMs,
        ),
      createEntry: (input) =>
        perform((): JournalEntry => {
          assertValid(input);
          if (!store.games().some((game) => game.id === input.gameId)) {
            throw new ServiceError('not_found', `There is no game ${input.gameId}`);
          }
          if (hasEntry(input.gameId)) throw duplicateEntry();
          const entry = newEntry(input.gameId, input);
          store.addEntry(entry);
          keepCaptures(entry.captures);
          return entry;
        }, delayMs),
      createEntryFromCatalog: (igdbId, fields) =>
        perform(() => {
          // Checked before adding anything, so a refused entry leaves no game behind.
          assertValid({ ...fields, gameId: 'new' });
          const mine = owned(igdbId);
          if (mine && hasEntry(mine.id)) throw duplicateEntry();
          const added = mine ? undefined : fromCatalog(igdbId);
          const game = mine ?? added!.game;
          const entry = newEntry(game.id, fields);
          if (added) store.addGame(game, added.details);
          store.addEntry(entry);
          keepCaptures(entry.captures);
          return { game, entry };
        }, delayMs),
      updateEntry: (id, input) =>
        perform((): JournalEntry => {
          const existing = store.entries().find((entry) => entry.id === id);
          if (!existing) throw new ServiceError('not_found', `There is no entry ${id}`);
          assertValid({ ...input, gameId: existing.gameId });
          const updated: JournalEntry = {
            id: existing.id,
            userId: existing.userId,
            gameId: existing.gameId,
            ...writtenFields(input),
            loggedAt: existing.loggedAt,
            captures: input.captureIds
              ? pickCaptures(input.captureIds, existing.captures)
              : existing.captures,
          };
          if (existing.suggestedGames) updated.suggestedGames = existing.suggestedGames;
          store.replaceEntry(updated);
          keepCaptures(updated.captures, existing.captures);
          return updated;
        }, delayMs),
      removeCapture: (entryId, captureId) =>
        perform((): JournalEntry => {
          const existing = store.entries().find((entry) => entry.id === entryId);
          if (!existing?.captures.some((capture) => capture.id === captureId)) {
            throw new ServiceError('not_found', `There is no capture ${captureId} to remove`);
          }
          const captures = existing.captures.filter((capture) => capture.id !== captureId);
          const updated: JournalEntry = { ...existing, captures };
          store.replaceEntry(updated);
          return updated;
        }, delayMs),
      deleteEntry: (id) =>
        perform(() => {
          if (!store.removeEntry(id))
            throw new ServiceError('not_found', `There is no entry ${id}`);
        }, delayMs),
      restoreEntry: (id) =>
        perform((): JournalEntry => {
          const entry = store.trashedEntry(id);
          if (!entry) throw new ServiceError('not_found', `There is nothing to restore for ${id}`);
          if (!store.games().some((game) => game.id === entry.gameId)) {
            throw new ServiceError('not_found', `There is no game ${entry.gameId}`);
          }
          const duplicate = store
            .entries()
            .some(
              (existing) => existing.userId === entry.userId && existing.gameId === entry.gameId,
            );
          if (duplicate) {
            throw new ServiceError('duplicate_entry', 'There is already an entry for this game');
          }
          store.restoreEntry(id);
          return entry;
        }, delayMs),
    },
    bookmarks: {
      listBookmarks: () => perform(() => store.bookmarks(), delayMs),
      addBookmark: (entryId, look) =>
        perform((): Bookmark => {
          const valid = validLook(look);
          if (!store.entries().some((entry) => entry.id === entryId)) {
            throw new ServiceError('not_found', `There is no entry ${entryId}`);
          }
          const bookmarks = store.bookmarks();
          if (bookmarks.some((bookmark) => bookmark.entryId === entryId)) {
            throw new ServiceError('duplicate_bookmark', 'This entry already has a bookmark');
          }
          if (bookmarks.length >= BOOKMARK_LIMIT) {
            throw new ServiceError(
              'bookmark_limit',
              `There are ${BOOKMARK_LIMIT} bookmarks already`,
            );
          }
          const bookmark: Bookmark = {
            entryId,
            userId: MOCK_USER.id,
            ...valid,
            createdAt: new Date().toISOString(),
          };
          store.addBookmark(bookmark);
          return bookmark;
        }, delayMs),
      updateBookmark: (entryId, look) =>
        perform((): Bookmark => {
          const valid = validLook(look);
          const existing = store.bookmarks().find((bookmark) => bookmark.entryId === entryId);
          if (!existing) throw new ServiceError('not_found', `There is no bookmark on ${entryId}`);
          const updated: Bookmark = { ...existing, ...valid };
          store.replaceBookmark(updated);
          return updated;
        }, delayMs),
      removeBookmark: (entryId) =>
        perform(() => {
          if (!store.bookmarks().some((bookmark) => bookmark.entryId === entryId)) {
            throw new ServiceError('not_found', `There is no bookmark on ${entryId}`);
          }
          store.removeBookmark(entryId);
        }, delayMs),
    },
    auth: {
      register: (input) =>
        perform((): User => {
          const email = normalizeEmail(input.email);
          if (!isValidEmail(email) || passwordProblems(input.password).length > 0) {
            throw new ServiceError('invalid', 'The account is not valid');
          }
          if (email === MOCK_USER.email) {
            throw new ServiceError('email_taken', 'There is already an account with that email');
          }
          // The mock has a single player and their data: a new account only changes who it is.
          signedIn = { ...currentUser(), id: newId('user'), email, displayName: input.displayName };
          return signedIn;
        }, delayMs),
      login: (input) =>
        perform((): User => {
          if (normalizeEmail(input.email) !== MOCK_USER.email || input.password !== password) {
            throw new ServiceError('invalid_credentials', 'The email or the password is not right');
          }
          signedIn = 'mock';
          return currentUser();
        }, delayMs),
      restoreSession: () => perform(() => sessionUser(), delayMs),
      logout: () =>
        perform(() => {
          signedIn = undefined;
        }, delayMs),
      logoutAll: () =>
        perform(() => {
          signedIn = undefined;
        }, delayMs),
      changePassword: (input) =>
        perform(() => {
          if (!sessionUser()) throw new ServiceError('unauthorized', 'Sign in to continue');
          if (input.currentPassword !== password) {
            throw new ServiceError('invalid_credentials', 'The password is not right');
          }
          if (passwordProblems(input.newPassword).length > 0) {
            throw new ServiceError('invalid', 'The new password is not valid');
          }
          password = input.newPassword;
        }, delayMs),
      onSessionExpired: (listener) => {
        expiredListeners.add(listener);
        return () => {
          expiredListeners.delete(listener);
        };
      },
    },
    users: {
      getCurrentUser: () => perform(currentUser, delayMs),
      updatePreferences: (changes) =>
        perform(() => {
          store.setPreferences({ ...store.preferences(), ...validPreferences(changes) });
          return currentUser();
        }, delayMs),
    },
    resetSampleData,
    expireSession,
    failCatalog,
    failCaptures,
  };
}
