import type { Bookmark, Game, JournalEntry } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { MOCK_ENTRIES } from './data/entries';
import { MOCK_GAMES } from './data/games';
import { PREFERENCES_KEY, STORAGE_KEY, createStore } from './store';

const NEW_ENTRY: JournalEntry = {
  id: 'entry-new',
  userId: 'user-1',
  gameId: 'game-custom-1',
  status: 'playing',
  loggedAt: '2026-11-09T10:00:00.000Z',
  captures: [],
};

const NEW_GAME: Game = {
  id: 'game-custom-1',
  title: 'Mi juego',
  source: 'custom',
  platforms: [],
  genres: [],
};

describe('createStore', () => {
  describe('without storage', () => {
    it('starts from the sample data and is not persistent', () => {
      const store = createStore(undefined);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(store.persistent()).toBe(false);
    });

    it('keeps changes in memory', () => {
      const store = createStore(undefined);
      store.addGame(NEW_GAME);
      store.addEntry(NEW_ENTRY);
      expect(store.entries()).toHaveLength(MOCK_ENTRIES.length + 1);
      expect(store.games().at(-1)).toEqual(NEW_GAME);
    });
  });

  describe('with storage', () => {
    it('is persistent and saves one versioned snapshot after each change', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      expect(store.persistent()).toBe(true);
      expect(storage.data.has(STORAGE_KEY)).toBe(false);

      store.addGame(NEW_GAME);
      store.addEntry(NEW_ENTRY);
      const saved = JSON.parse(storage.data.get(STORAGE_KEY)!);
      expect(saved.version).toBe(1);
      expect(saved.customGames).toEqual([NEW_GAME]);
      expect(saved.entries).toHaveLength(MOCK_ENTRIES.length + 1);
    });

    it('does not leave the probe it uses to test the storage behind', () => {
      const storage = createFakeStorage();
      createStore(storage);
      expect([...storage.data.keys()]).toEqual([]);
    });

    it('lets a second store read what the first one saved', () => {
      const storage = createFakeStorage();
      const first = createStore(storage);
      first.addGame(NEW_GAME);
      first.addEntry(NEW_ENTRY);

      const second = createStore(storage);
      expect(second.entries().map((e) => e.id)).toContain('entry-new');
      expect(second.games().map((g) => g.id)).toContain('game-custom-1');
    });

    it('replaces an entry by id and saves it', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      const original = store.entries()[0]!;
      store.replaceEntry({ ...original, review: 'Cambiada' });

      expect(store.entries()).toHaveLength(MOCK_ENTRIES.length);
      expect(store.entries()[0]!.review).toBe('Cambiada');
      expect(createStore(storage).entries()[0]!.review).toBe('Cambiada');
    });

    it('goes back to the sample data on reset and removes the stored copy', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addGame(NEW_GAME);
      store.addEntry(NEW_ENTRY);

      store.reset();
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(storage.data.has(STORAGE_KEY)).toBe(false);
      expect(createStore(storage).entries()).toEqual(MOCK_ENTRIES);
    });
  });

  describe('with stored data that cannot be used', () => {
    it.each([
      ['corrupt JSON', '{not json'],
      ['another version', JSON.stringify({ version: 2, entries: [], customGames: [] })],
      ['no version', JSON.stringify({ entries: [], customGames: [] })],
      ['entries that are not a list', JSON.stringify({ version: 1, entries: {}, customGames: [] })],
      [
        'an entry with an unknown status',
        JSON.stringify({
          version: 1,
          entries: [{ ...NEW_ENTRY, status: 'finished' }],
          customGames: [],
        }),
      ],
      [
        'a game without a title',
        JSON.stringify({ version: 1, entries: [], customGames: [{ id: 'x' }] }),
      ],
      ['a value that is not an object', '42'],
    ])('starts again from the sample data when it finds %s', (_name, raw) => {
      const storage = createFakeStorage();
      storage.data.set(STORAGE_KEY, raw);
      const store = createStore(storage);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(store.persistent()).toBe(true);
    });

    it('overwrites the unusable data on the next change', () => {
      const storage = createFakeStorage();
      storage.data.set(STORAGE_KEY, '{not json');
      const store = createStore(storage);
      store.addGame(NEW_GAME);
      expect(JSON.parse(storage.data.get(STORAGE_KEY)!).customGames).toEqual([NEW_GAME]);
    });
  });

  describe('with a storage that fails', () => {
    it('keeps working in memory when reading fails, and says it is not persistent', () => {
      const store = createStore(createFakeStorage({ failReads: true }));
      expect(store.persistent()).toBe(false);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      store.addEntry(NEW_ENTRY);
      expect(store.entries()).toHaveLength(MOCK_ENTRIES.length + 1);
    });

    it('keeps working in memory when writing fails, and says it is not persistent', () => {
      const store = createStore(createFakeStorage({ failWrites: true }));
      expect(store.persistent()).toBe(false);
      store.addGame(NEW_GAME);
      store.addEntry(NEW_ENTRY);
      expect(store.persistent()).toBe(false);
      expect(store.entries()).toHaveLength(MOCK_ENTRIES.length + 1);
      store.reset();
      expect(store.entries()).toEqual(MOCK_ENTRIES);
    });

    it('becomes not persistent when a later write fails', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      expect(store.persistent()).toBe(true);
      storage.setItem = () => {
        throw new Error('quota exceeded');
      };
      store.addEntry(NEW_ENTRY);
      expect(store.persistent()).toBe(false);
      expect(store.entries()).toHaveLength(MOCK_ENTRIES.length + 1);
    });
  });

  describe('removing', () => {
    const SAMPLE_ENTRY = MOCK_ENTRIES[0]!;
    const SAMPLE_GAME = MOCK_GAMES.find((game) => game.id === SAMPLE_ENTRY.gameId)!;

    it('removes an entry, keeps it to restore and leaves its game', () => {
      const store = createStore(createFakeStorage());
      expect(store.removeEntry(SAMPLE_ENTRY.id)).toBe(true);
      expect(store.entries().map((entry) => entry.id)).not.toContain(SAMPLE_ENTRY.id);
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(store.trashedEntry(SAMPLE_ENTRY.id)).toEqual(SAMPLE_ENTRY);
    });

    it('says so when there is nothing to remove', () => {
      const store = createStore(createFakeStorage());
      expect(store.removeEntry('entry-nope')).toBe(false);
      expect(store.removeGame('game-nope')).toBe(false);
    });

    it('removes a sample game with its entry in a single save', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      const setItem = vi.spyOn(storage, 'setItem');

      expect(store.removeGame(SAMPLE_GAME.id)).toBe(true);
      expect(setItem).toHaveBeenCalledTimes(1);
      expect(store.games().map((game) => game.id)).not.toContain(SAMPLE_GAME.id);
      expect(store.entries().map((entry) => entry.id)).not.toContain(SAMPLE_ENTRY.id);
      expect(store.trashedGame(SAMPLE_GAME.id)).toEqual({ game: SAMPLE_GAME, entry: SAMPLE_ENTRY });
    });

    it('removes a game created by the player and one that has no entry', () => {
      const store = createStore(createFakeStorage());
      store.addGame(NEW_GAME);
      expect(store.removeGame(NEW_GAME.id)).toBe(true);
      expect(store.games().map((game) => game.id)).not.toContain(NEW_GAME.id);
      expect(store.trashedGame(NEW_GAME.id)).toEqual({ game: NEW_GAME });
    });

    it('keeps what was removed after reading the data again', () => {
      const storage = createFakeStorage();
      const first = createStore(storage);
      first.removeGame(SAMPLE_GAME.id);
      first.addGame(NEW_GAME);
      first.removeGame(NEW_GAME.id);

      const second = createStore(storage);
      expect(second.games().map((game) => game.id)).not.toContain(SAMPLE_GAME.id);
      expect(second.games().map((game) => game.id)).not.toContain(NEW_GAME.id);
      expect(second.entries().map((entry) => entry.id)).not.toContain(SAMPLE_ENTRY.id);
      expect(JSON.parse(storage.data.get(STORAGE_KEY)!).removedGameIds).toEqual([SAMPLE_GAME.id]);
    });

    it('does not keep the trash after reading the data again', () => {
      const storage = createFakeStorage();
      const first = createStore(storage);
      first.removeEntry(SAMPLE_ENTRY.id);
      expect(createStore(storage).trashedEntry(SAMPLE_ENTRY.id)).toBeUndefined();
      expect(JSON.stringify([...storage.data.values()])).not.toContain('trash');
    });

    it('brings back an entry, a sample game with its entry and a game of the player', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.removeEntry(SAMPLE_ENTRY.id);
      store.restoreEntry(SAMPLE_ENTRY.id);
      expect(store.entries().find((entry) => entry.id === SAMPLE_ENTRY.id)).toEqual(SAMPLE_ENTRY);
      expect(store.trashedEntry(SAMPLE_ENTRY.id)).toBeUndefined();

      store.removeGame(SAMPLE_GAME.id);
      store.restoreGame(SAMPLE_GAME.id);
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(store.entries().find((entry) => entry.id === SAMPLE_ENTRY.id)).toEqual(SAMPLE_ENTRY);
      expect(JSON.parse(storage.data.get(STORAGE_KEY)!).removedGameIds).toEqual([]);

      store.addGame(NEW_GAME);
      store.removeGame(NEW_GAME.id);
      store.restoreGame(NEW_GAME.id);
      expect(store.games().at(-1)).toEqual(NEW_GAME);
    });

    it('goes back to the sample data on reset, including the removed games and the trash', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.removeGame(SAMPLE_GAME.id);
      store.removeEntry(MOCK_ENTRIES[1]!.id);

      store.reset();
      expect(store.games()).toEqual(MOCK_GAMES);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.trashedGame(SAMPLE_GAME.id)).toBeUndefined();
      expect(store.trashedEntry(MOCK_ENTRIES[1]!.id)).toBeUndefined();
      expect(createStore(storage).games()).toEqual(MOCK_GAMES);
    });

    it('keeps working in memory when the storage refuses the write', () => {
      const store = createStore(createFakeStorage({ failWrites: true }));
      store.removeGame(SAMPLE_GAME.id);
      expect(store.persistent()).toBe(false);
      expect(store.games().map((game) => game.id)).not.toContain(SAMPLE_GAME.id);
      store.restoreGame(SAMPLE_GAME.id);
      expect(store.games()).toEqual(MOCK_GAMES);
    });

    it('reads what was saved before games could be removed', () => {
      const storage = createFakeStorage();
      storage.data.set(
        STORAGE_KEY,
        JSON.stringify({ version: 1, entries: [NEW_ENTRY], customGames: [NEW_GAME] }),
      );
      const store = createStore(storage);
      expect(store.entries()).toEqual([NEW_ENTRY]);
      expect(store.games()).toEqual([...MOCK_GAMES, NEW_GAME]);
    });

    it('ignores a snapshot whose list of removed games is not a list of ids', () => {
      const storage = createFakeStorage();
      storage.data.set(
        STORAGE_KEY,
        JSON.stringify({ version: 1, entries: [], customGames: [], removedGameIds: [3] }),
      );
      const store = createStore(storage);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.games()).toEqual(MOCK_GAMES);
    });
  });

  describe('bookmarks', () => {
    const SAMPLE_ENTRY = MOCK_ENTRIES[0]!;
    const OTHER_ENTRY = MOCK_ENTRIES[1]!;
    const bookmark = (entryId: string, color: Bookmark['color'] = 'sage'): Bookmark => ({
      entryId,
      userId: 'user-1',
      style: 'ribbon',
      color,
      createdAt: '2026-11-26T10:00:00.000Z',
    });

    it('starts without bookmarks', () => {
      expect(createStore(createFakeStorage()).bookmarks()).toEqual([]);
    });

    it('adds, replaces and removes a bookmark, and a second store reads them back', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addBookmark(bookmark(SAMPLE_ENTRY.id));
      store.addBookmark(bookmark(OTHER_ENTRY.id, 'rose'));
      store.replaceBookmark({ ...bookmark(SAMPLE_ENTRY.id, 'blue'), style: 'washi' });
      store.removeBookmark(OTHER_ENTRY.id);

      const expected = [{ ...bookmark(SAMPLE_ENTRY.id, 'blue'), style: 'washi' }];
      expect(store.bookmarks()).toEqual(expected);
      expect(JSON.parse(storage.data.get(STORAGE_KEY)!).bookmarks).toEqual(expected);
      expect(createStore(storage).bookmarks()).toEqual(expected);
    });

    it('reads a snapshot saved before bookmarks existed, without bookmarks', () => {
      const storage = createFakeStorage();
      storage.data.set(
        STORAGE_KEY,
        JSON.stringify({ version: 1, entries: [NEW_ENTRY], customGames: [NEW_GAME] }),
      );
      const store = createStore(storage);
      expect(store.entries()).toEqual([NEW_ENTRY]);
      expect(store.bookmarks()).toEqual([]);
    });

    it.each([
      ['not a list', { entryId: 'entry-1' }],
      ['an unknown style', [{ ...bookmark('entry-1'), style: 'sticker' }]],
      ['an unknown colour', [{ ...bookmark('entry-1'), color: 'purple' }]],
      ['no entry', [{ ...bookmark('entry-1'), entryId: 3 }]],
    ])('ignores the whole snapshot when the bookmarks are %s', (_case, bookmarks) => {
      const storage = createFakeStorage();
      storage.data.set(
        STORAGE_KEY,
        JSON.stringify({ version: 1, entries: [NEW_ENTRY], customGames: [], bookmarks }),
      );
      const store = createStore(storage);
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.bookmarks()).toEqual([]);
    });

    it('ignores the bookmarks of entries that do not exist', () => {
      const storage = createFakeStorage();
      storage.data.set(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          entries: [SAMPLE_ENTRY],
          customGames: [],
          bookmarks: [bookmark(SAMPLE_ENTRY.id), bookmark('entry-gone')],
        }),
      );
      expect(createStore(storage).bookmarks()).toEqual([bookmark(SAMPLE_ENTRY.id)]);
    });

    it('removes the bookmark with its entry in the same save, and restoring does not bring it back', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addBookmark(bookmark(SAMPLE_ENTRY.id));
      const setItem = vi.spyOn(storage, 'setItem');

      store.removeEntry(SAMPLE_ENTRY.id);
      expect(setItem).toHaveBeenCalledTimes(1);
      expect(store.bookmarks()).toEqual([]);
      store.restoreEntry(SAMPLE_ENTRY.id);
      expect(store.entries().map((entry) => entry.id)).toContain(SAMPLE_ENTRY.id);
      expect(store.bookmarks()).toEqual([]);
      expect(JSON.parse(storage.data.get(STORAGE_KEY)!).bookmarks).toEqual([]);
    });

    it('removes the bookmark with its game in the same save, and restoring does not bring it back', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addBookmark(bookmark(SAMPLE_ENTRY.id));
      store.addBookmark(bookmark(OTHER_ENTRY.id));
      const setItem = vi.spyOn(storage, 'setItem');

      store.removeGame(SAMPLE_ENTRY.gameId);
      expect(setItem).toHaveBeenCalledTimes(1);
      expect(store.bookmarks()).toEqual([bookmark(OTHER_ENTRY.id)]);
      store.restoreGame(SAMPLE_ENTRY.gameId);
      expect(store.bookmarks()).toEqual([bookmark(OTHER_ENTRY.id)]);
    });

    it('removes the bookmarks on reset', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addBookmark(bookmark(SAMPLE_ENTRY.id));
      store.reset();
      expect(store.bookmarks()).toEqual([]);
      expect(createStore(storage).bookmarks()).toEqual([]);
    });
  });

  describe('preferences', () => {
    it('starts without preferences and saves them under their own key', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      expect(store.preferences()).toEqual({});
      store.setPreferences({ locale: 'en' });
      expect(store.preferences()).toEqual({ locale: 'en' });
      expect(JSON.parse(storage.data.get(PREFERENCES_KEY)!)).toEqual({ locale: 'en' });
      expect(storage.data.has(STORAGE_KEY)).toBe(false);
    });

    it('lets a second store read them back', () => {
      const storage = createFakeStorage();
      createStore(storage).setPreferences({ locale: 'en' });
      expect(createStore(storage).preferences()).toEqual({ locale: 'en' });
    });

    it.each(['{"locale":"fr"}', '{"locale":3}', '["en"]', 'not json', 'null'])(
      'ignores unusable stored preferences: %s',
      (raw) => {
        const storage = createFakeStorage();
        storage.data.set(PREFERENCES_KEY, raw);
        expect(createStore(storage).preferences()).toEqual({});
      },
    );

    it('keeps them in memory when the storage fails', () => {
      const store = createStore(createFakeStorage({ failWrites: true }));
      store.setPreferences({ locale: 'en' });
      expect(store.preferences()).toEqual({ locale: 'en' });
      expect(store.persistent()).toBe(false);
    });

    it('keeps them on reset, in memory and in storage', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.addEntry(NEW_ENTRY);
      store.setPreferences({ locale: 'en' });
      store.reset();
      expect(store.entries()).toEqual(MOCK_ENTRIES);
      expect(store.preferences()).toEqual({ locale: 'en' });
      expect(storage.data.has(STORAGE_KEY)).toBe(false);
      expect(createStore(storage).preferences()).toEqual({ locale: 'en' });
    });

    it('does not change the snapshot', () => {
      const storage = createFakeStorage();
      const store = createStore(storage);
      store.setPreferences({ locale: 'en' });
      store.addEntry(NEW_ENTRY);
      expect(Object.keys(JSON.parse(storage.data.get(STORAGE_KEY)!)).sort()).toEqual([
        'bookmarks',
        'customGames',
        'entries',
        'gameDetails',
        'removedGameIds',
        'version',
      ]);
    });
  });

  describe('the sample data', () => {
    it('is never changed by what a store does', () => {
      const before = structuredClone({ entries: MOCK_ENTRIES, games: MOCK_GAMES });
      const store = createStore(createFakeStorage());
      store.addGame(NEW_GAME);
      store.addEntry(NEW_ENTRY);
      store.replaceEntry({ ...store.entries()[0]!, review: 'Cambiada' });
      store.entries()[1]!.review = 'Mutada por fuera';
      store.games()[0]!.title = 'Mutado por fuera';
      store.reset();
      expect({ entries: MOCK_ENTRIES, games: MOCK_GAMES }).toEqual(before);
    });

    it('is not shared between two stores', () => {
      const a = createStore(undefined);
      const b = createStore(undefined);
      a.entries()[0]!.review = 'Solo en a';
      expect(b.entries()[0]!.review).toBe(MOCK_ENTRIES[0]!.review);
    });
  });
});
