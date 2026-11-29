/*
 * The services of the app, over the API. Everything here (and `../errors`, `../types`) imports only
 * relative paths and `@game-journal/contracts`, never `@/`: the contract test of the API
 * (`apps/api/src/contract/`) runs these same services against the real API.
 */
import type { AuthResponse, Bookmark, Game, JournalEntry, User } from '@game-journal/contracts';
import { isServiceError } from '../errors';
import type { Services } from '../types';
import { REFRESH_PATH, createClient, type Fetch } from './client';
import { createSession } from './session';

export interface HttpServicesOptions {
  /** Where the API lives. In the app, `/api/v1`, which the dev server sends on to the API. */
  baseUrl?: string;
  fetch?: Fetch;
}

const id = (value: string) => encodeURIComponent(value);

export function createHttpServices({
  baseUrl = '/api/v1',
  fetch = globalThis.fetch.bind(globalThis),
}: HttpServicesOptions = {}): Services {
  // The refresh token travels in its cookie: the body only has to be JSON (the API's CSRF guard).
  const session = createSession(() => request<AuthResponse>('POST', REFRESH_PATH, {}));
  const request = createClient({ baseUrl, fetch, session });

  /** Keeps the access token of a new session and answers its player. */
  const signedIn = ({ accessToken, user }: AuthResponse): User => {
    session.setToken(accessToken);
    return user;
  };

  return {
    auth: {
      register: async (input) =>
        signedIn(await request<AuthResponse>('POST', '/auth/register', input)),
      login: async (input) => signedIn(await request<AuthResponse>('POST', '/auth/login', input)),
      restoreSession: async () => {
        try {
          return signedIn(await request<AuthResponse>('POST', REFRESH_PATH, {}));
        } catch (error) {
          if (isServiceError(error, 'unauthorized')) return undefined;
          throw error;
        }
      },
      logout: async () => {
        try {
          await request<void>('POST', '/auth/logout', {});
        } catch {
          // Signing out here never fails; the session left on the server expires on its own.
        } finally {
          session.setToken(undefined);
        }
      },
      logoutAll: async () => {
        await request<void>('POST', '/auth/logout-all', {});
        session.setToken(undefined);
      },
      changePassword: async (input) => {
        signedIn(await request<AuthResponse>('POST', '/auth/password', input));
      },
      onSessionExpired: (listener) => session.onExpired(listener),
    },
    games: {
      listGames: () => request<Game[]>('GET', '/games'),
      getGame: async (gameId) => {
        try {
          return await request<Game>('GET', `/games/${id(gameId)}`);
        } catch (error) {
          if (isServiceError(error, 'not_found')) return undefined;
          throw error;
        }
      },
      createGame: (title) => request<Game>('POST', '/games', { title }),
      deleteGame: (gameId) => request<void>('DELETE', `/games/${id(gameId)}`),
      restoreGame: (gameId) => request<Game>('POST', `/games/${id(gameId)}/restore`),
    },
    journal: {
      listEntries: () => request<JournalEntry[]>('GET', '/entries'),
      createEntry: (input) => request<JournalEntry>('POST', '/entries', input),
      updateEntry: (entryId, input) =>
        request<JournalEntry>('PUT', `/entries/${id(entryId)}`, input),
      deleteEntry: (entryId) => request<void>('DELETE', `/entries/${id(entryId)}`),
      restoreEntry: (entryId) => request<JournalEntry>('POST', `/entries/${id(entryId)}/restore`),
    },
    bookmarks: {
      listBookmarks: () => request<Bookmark[]>('GET', '/bookmarks'),
      addBookmark: (entryId, { style, color }) =>
        request<Bookmark>('POST', '/bookmarks', { entryId, style, color }),
      updateBookmark: (entryId, { style, color }) =>
        request<Bookmark>('PATCH', `/bookmarks/${id(entryId)}`, { style, color }),
      removeBookmark: (entryId) => request<void>('DELETE', `/bookmarks/${id(entryId)}`),
    },
    users: {
      getCurrentUser: () => request<User>('GET', '/users/me'),
      updatePreferences: (changes) => request<User>('PATCH', '/users/me/preferences', changes),
    },
  };
}
