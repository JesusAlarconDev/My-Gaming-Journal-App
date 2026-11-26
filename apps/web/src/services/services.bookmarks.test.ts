import { BOOKMARK_LIMIT, type BookmarkLook } from '@game-journal/contracts';
import { createFakeStorage } from '@/test/fakeStorage';
import { isServiceError, type ServiceErrorCode } from './errors';
import { MOCK_ENTRIES } from './mock/data/entries';
import { MOCK_GAMES } from './mock/data/games';
import { createMockServices } from './mock';

const ENTRY = MOCK_ENTRIES[0]!;
const OTHER = MOCK_ENTRIES[1]!;
const LOOK: BookmarkLook = { style: 'ribbon', color: 'sage' };

const fresh = () => createMockServices({ storage: createFakeStorage() });

async function expectCode(promise: Promise<unknown>, code: ServiceErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(isServiceError(error, code)).toBe(true);
}

describe('bookmarks', () => {
  it('starts without bookmarks', async () => {
    expect(await fresh().bookmarks.listBookmarks()).toEqual([]);
  });

  it('puts, changes and removes a bookmark', async () => {
    const services = fresh();
    const before = Date.now();
    const added = await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    expect(added).toMatchObject({ entryId: ENTRY.id, userId: 'user-1', ...LOOK });
    expect(Date.parse(added.createdAt)).toBeGreaterThanOrEqual(before - 1000);

    const updated = await services.bookmarks.updateBookmark(ENTRY.id, {
      style: 'washi',
      color: 'gold',
    });
    expect(updated).toEqual({ ...added, style: 'washi', color: 'gold' });
    expect(await services.bookmarks.listBookmarks()).toEqual([updated]);

    await services.bookmarks.removeBookmark(ENTRY.id);
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
  });

  it('stores only the look of what it is sent', async () => {
    const services = fresh();
    const sneaky = { ...LOOK, extra: 'no' } as BookmarkLook;
    expect(await services.bookmarks.addBookmark(ENTRY.id, sneaky)).not.toHaveProperty('extra');
  });

  it('hands out copies', async () => {
    const services = fresh();
    const added = await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    added.color = 'rose';
    (await services.bookmarks.listBookmarks())[0]!.color = 'blue';
    expect((await services.bookmarks.listBookmarks())[0]!.color).toBe('sage');
  });

  it('refuses an unknown entry, a second bookmark and an unknown look', async () => {
    const services = fresh();
    await expectCode(services.bookmarks.addBookmark('entry-nope', LOOK), 'not_found');
    await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    await expectCode(services.bookmarks.addBookmark(ENTRY.id, LOOK), 'duplicate_bookmark');
    await expectCode(
      services.bookmarks.addBookmark(OTHER.id, { ...LOOK, style: 'sticker' } as never),
      'invalid',
    );
    await expectCode(
      services.bookmarks.updateBookmark(ENTRY.id, { ...LOOK, color: 'purple' } as never),
      'invalid',
    );
  });

  it('refuses to change or remove a bookmark that does not exist', async () => {
    const services = fresh();
    await expectCode(services.bookmarks.updateBookmark(ENTRY.id, LOOK), 'not_found');
    await expectCode(services.bookmarks.removeBookmark(ENTRY.id), 'not_found');
  });

  it(`refuses a bookmark beyond the limit of ${BOOKMARK_LIMIT}`, async () => {
    const services = fresh();
    const freeGames = MOCK_GAMES.filter((game) => !MOCK_ENTRIES.some((e) => e.gameId === game.id));
    for (const game of freeGames.slice(0, BOOKMARK_LIMIT + 1 - MOCK_ENTRIES.length)) {
      await services.journal.createEntry({ gameId: game.id, status: 'playing' });
    }
    const entries = await services.journal.listEntries();
    expect(entries.length).toBeGreaterThan(BOOKMARK_LIMIT);

    for (const entry of entries.slice(0, BOOKMARK_LIMIT)) {
      await services.bookmarks.addBookmark(entry.id, LOOK);
    }
    await expectCode(
      services.bookmarks.addBookmark(entries[BOOKMARK_LIMIT]!.id, LOOK),
      'bookmark_limit',
    );
    expect(await services.bookmarks.listBookmarks()).toHaveLength(BOOKMARK_LIMIT);
  });

  it('removes the bookmark of a removed entry, and restoring the entry does not bring it back', async () => {
    const services = fresh();
    await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    await services.journal.deleteEntry(ENTRY.id);
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
    await services.journal.restoreEntry(ENTRY.id);
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
  });

  it('removes the bookmark of a removed game, and restoring the game does not bring it back', async () => {
    const services = fresh();
    await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    await services.games.deleteGame(ENTRY.gameId);
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
    await services.games.restoreGame(ENTRY.gameId);
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
  });

  it('removes the bookmarks when going back to the sample data', async () => {
    const services = fresh();
    await services.bookmarks.addBookmark(ENTRY.id, LOOK);
    await services.sandbox.resetSampleData();
    expect(await services.bookmarks.listBookmarks()).toEqual([]);
  });

  it('keeps the bookmarks for the next visit', async () => {
    const storage = createFakeStorage();
    const first = createMockServices({ storage });
    await first.bookmarks.addBookmark(ENTRY.id, { style: 'tab', color: 'blue' });

    const second = createMockServices({ storage });
    expect(await second.bookmarks.listBookmarks()).toMatchObject([
      { entryId: ENTRY.id, style: 'tab', color: 'blue' },
    ]);
  });
});
