import type { Game, JournalEntry } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { MOCK_ENTRIES } from './data/entries';
import { MOCK_GAMES } from './data/games';
import { STORAGE_KEY, createStore } from './store';

const NEW_ENTRY: JournalEntry = {
  id: 'entry-new',
  userId: 'user-1',
  gameId: 'game-custom-1',
  status: 'playing',
  loggedAt: '2026-11-09T10:00:00.000Z',
  images: [],
};

const NEW_GAME: Game = { id: 'game-custom-1', title: 'Mi juego', platforms: [], genres: [] };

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
