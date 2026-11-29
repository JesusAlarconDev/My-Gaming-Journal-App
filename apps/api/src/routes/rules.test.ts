import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { removeEntry } from '../services/entries.service';
import { removeGame } from '../services/games.service';
import { api, testPlayer, errorCode, expectNoInternalFields, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame, insertUser } from '../test/factories';

withTestDatabase();
withTestPlayer();

afterEach(() => {
  vi.restoreAllMocks();
});

/** A game with an entry and a bookmark, for the given player. */
async function markedGame(userId: Awaited<ReturnType<typeof testPlayer>>, title = 'Hades') {
  const game = await insertGame(userId, { title });
  const entry = await insertEntry(userId, game._id);
  await insertBookmark(userId, entry._id);
  return { gameId: game._id, entryId: entry._id };
}

describe('transactions are all or nothing (CA-12)', () => {
  it('leaves the game, the entry and the bookmark in place when removing a game fails', async () => {
    const userId = await testPlayer();
    const { gameId, entryId } = await markedGame(userId);
    vi.spyOn(BookmarkModel, 'deleteOne').mockImplementationOnce(() => {
      throw new Error('The disk is full');
    });
    await expect(removeGame(userId.toString(), gameId.toString())).rejects.toThrow(
      'The disk is full',
    );
    expect((await GameModel.findById(gameId).lean())?.deletedAt).toBeNull();
    expect((await JournalEntryModel.findById(entryId).lean())?.deletedAt).toBeNull();
    expect(await BookmarkModel.countDocuments()).toBe(1);
  });

  it('leaves the entry and its bookmark in place when removing an entry fails', async () => {
    const userId = await testPlayer();
    const { entryId } = await markedGame(userId);
    vi.spyOn(BookmarkModel, 'deleteOne').mockImplementationOnce(() => {
      throw new Error('The disk is full');
    });
    await expect(removeEntry(userId.toString(), entryId.toString())).rejects.toThrow();
    expect((await JournalEntryModel.findById(entryId).lean())?.deletedAt).toBeNull();
    expect(await BookmarkModel.countDocuments()).toBe(1);
  });

  it('answers a failure inside the API with 500 internal', async () => {
    const userId = await testPlayer();
    const { gameId } = await markedGame(userId);
    vi.spyOn(BookmarkModel, 'deleteOne').mockImplementationOnce(() => {
      throw new Error('The disk is full');
    });
    const response = await api().delete(`/api/v1/games/${gameId.toString()}`);
    expect(response.status).toBe(500);
    expect(errorCode(response)).toBe('internal');
    expect(response.text).not.toContain('disk');
  });
});

describe('each player only sees their own data (CA-16)', () => {
  it('hides the data of another player and answers 404 for it', async () => {
    await testPlayer();
    const stranger = (await insertUser({ displayName: 'Stranger' }))._id;
    const { gameId, entryId } = await markedGame(stranger, 'Celeste');
    const game = gameId.toString();
    const entry = entryId.toString();

    expect((await api().get('/api/v1/games')).body).toEqual([]);
    expect((await api().get('/api/v1/entries')).body).toEqual([]);
    expect((await api().get('/api/v1/bookmarks')).body).toEqual([]);

    const attempts = [
      api().get(`/api/v1/games/${game}`),
      api().delete(`/api/v1/games/${game}`),
      api().post(`/api/v1/entries`).send({ gameId: game, status: 'playing' }),
      api().put(`/api/v1/entries/${entry}`).send({ status: 'completed' }),
      api().delete(`/api/v1/entries/${entry}`),
      api().post('/api/v1/bookmarks').send({ entryId: entry, style: 'tab', color: 'sage' }),
      api().patch(`/api/v1/bookmarks/${entry}`).send({ style: 'tab', color: 'sage' }),
      api().delete(`/api/v1/bookmarks/${entry}`),
    ];
    for (const attempt of attempts) {
      const response = await attempt;
      expect(response.status).toBe(404);
      expect(errorCode(response)).toBe('not_found');
    }

    await GameModel.updateOne({ _id: gameId }, { deletedAt: new Date() });
    await JournalEntryModel.updateOne({ _id: entryId }, { deletedAt: new Date() });
    expect((await api().post(`/api/v1/games/${game}/restore`)).status).toBe(404);
    expect((await api().post(`/api/v1/entries/${entry}/restore`)).status).toBe(404);

    expect(await BookmarkModel.countDocuments({ userId: stranger })).toBe(1);
  });
});

describe('no response shows how data is stored (CA-8)', () => {
  it('checks every successful response with a body', async () => {
    const created = await api().post('/api/v1/games').send({ title: 'Hades' });
    const gameId = created.body.id as string;
    const entry = await api().post('/api/v1/entries').send({ gameId, status: 'playing' });
    const entryId = entry.body.id as string;
    const responses = [
      created,
      entry,
      await api().get('/api/v1/users/me'),
      await api().patch('/api/v1/users/me/preferences').send({ locale: 'en' }),
      await api().get('/api/v1/games'),
      await api().get(`/api/v1/games/${gameId}`),
      await api().get('/api/v1/entries'),
      await api().put(`/api/v1/entries/${entryId}`).send({ status: 'completed', rating: 4 }),
      await api().post('/api/v1/bookmarks').send({ entryId, style: 'tab', color: 'sage' }),
      await api().patch(`/api/v1/bookmarks/${entryId}`).send({ style: 'washi', color: 'gold' }),
      await api().get('/api/v1/bookmarks'),
    ];
    await api().delete(`/api/v1/games/${gameId}`);
    responses.push(await api().post(`/api/v1/games/${gameId}/restore`));
    await api().delete(`/api/v1/entries/${entryId}`);
    responses.push(await api().post(`/api/v1/entries/${entryId}/restore`));

    for (const response of responses) {
      expect(response.status).toBeLessThan(300);
      expectNoInternalFields(response);
    }
  });
});
