import type { Types } from 'mongoose';
import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame, insertUser } from '../test/factories';
import { createFakeCatalog } from '../test/fakeCatalog';
import { createGame, getGame, listGames, removeGame, restoreGame } from './games.service';

withTestDatabase();

const catalog = createFakeCatalog();

let userId: Types.ObjectId;
let user: string;

beforeEach(async () => {
  catalog.reset();
  userId = (await insertUser())._id;
  user = userId.toString();
});

describe('listGames', () => {
  it('sorts alphabetically regardless of case and accents (CA-21)', async () => {
    for (const title of ['Zelda', 'abzû', 'Ápex']) await createGame(user, title);
    expect((await listGames(user)).map((game) => game.title)).toEqual(['abzû', 'Ápex', 'Zelda']);
  });

  it('leaves out removed games and games of other players', async () => {
    await insertGame(userId, { title: 'Hades' });
    await insertGame(userId, { title: 'Celeste', deletedAt: new Date() });
    await insertGame((await insertUser())._id, { title: 'Inside' });
    expect((await listGames(user)).map((game) => game.title)).toEqual(['Hades']);
  });
});

describe('getGame', () => {
  it('answers not_found for removed and unknown games', async () => {
    const removed = await insertGame(userId, { deletedAt: new Date() });
    await expect(getGame(catalog, user, removed._id.toString())).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(getGame(catalog, user, 'abc')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('createGame', () => {
  it('creates a game with no platforms, genres or cover', async () => {
    const { game, created } = await createGame(user, 'Hollow Knight');
    expect(created).toBe(true);
    expect(game).toEqual({
      id: game.id,
      title: 'Hollow Knight',
      source: 'custom',
      platforms: [],
      genres: [],
    });
  });

  it('returns the live game that has the same title (CA-10)', async () => {
    const { game } = await createGame(user, 'Pokémon Rojo');
    for (const title of ['pokemon rojo', 'POKÉMON ROJO', 'Pokemon Rojo']) {
      const again = await createGame(user, title);
      expect(again).toEqual({ game, created: false });
    }
    expect(await GameModel.countDocuments()).toBe(1);
  });

  it('creates a new game when the one with that title was removed', async () => {
    const removed = await insertGame(userId, { title: 'Hades', deletedAt: new Date() });
    const { game, created } = await createGame(user, 'Hades');
    expect(created).toBe(true);
    expect(game.id).not.toBe(removed._id.toString());
  });

  it('does not duplicate a game created twice at once', async () => {
    const results = await Promise.all([createGame(user, 'Celeste'), createGame(user, 'Celeste')]);
    expect(results[0].game.id).toBe(results[1].game.id);
    expect(await GameModel.countDocuments({ deletedAt: null })).toBe(1);
  });
});

describe('removeGame', () => {
  it('removes the game, its entry and the bookmark of that entry (CA-12)', async () => {
    const game = await insertGame(userId);
    const entry = await insertEntry(userId, game._id);
    await insertBookmark(userId, entry._id);
    await removeGame(user, game._id.toString());
    expect((await GameModel.findById(game._id).lean())?.deletedAt).toBeInstanceOf(Date);
    const removedEntry = await JournalEntryModel.findById(entry._id).lean();
    expect(removedEntry?.deletedAt).toBeInstanceOf(Date);
    expect(removedEntry?.deletedWithGame).toBe(true);
    expect(await BookmarkModel.countDocuments()).toBe(0);
  });

  it('answers not_found the second time', async () => {
    const game = await insertGame(userId);
    await removeGame(user, game._id.toString());
    await expect(removeGame(user, game._id.toString())).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('restoreGame', () => {
  it('brings back the game and the entry removed with it, with the same ids (CA-13)', async () => {
    const game = await insertGame(userId, { title: 'Hades' });
    const entry = await insertEntry(userId, game._id);
    await insertBookmark(userId, entry._id);
    await removeGame(user, game._id.toString());
    const restored = await restoreGame(user, game._id.toString());
    expect(restored.id).toBe(game._id.toString());
    const back = await JournalEntryModel.findById(entry._id).lean();
    expect(back?.deletedAt).toBeNull();
    expect(back?.deletedWithGame).toBe(false);
    expect(await BookmarkModel.countDocuments()).toBe(0);
  });

  it('does not bring back an entry removed on its own before', async () => {
    const game = await insertGame(userId);
    const entry = await insertEntry(userId, game._id, { deletedAt: new Date() });
    await removeGame(user, game._id.toString());
    await restoreGame(user, game._id.toString());
    expect((await JournalEntryModel.findById(entry._id).lean())?.deletedAt).toBeInstanceOf(Date);
  });

  it('answers duplicate_game when a live game has the title by now (CA-14)', async () => {
    const game = await insertGame(userId, { title: 'Hades' });
    await removeGame(user, game._id.toString());
    await createGame(user, 'HADES');
    await expect(restoreGame(user, game._id.toString())).rejects.toMatchObject({
      code: 'duplicate_game',
    });
  });

  it('answers not_found for a live game and the second time (CA-14)', async () => {
    const game = await insertGame(userId);
    await expect(restoreGame(user, game._id.toString())).rejects.toMatchObject({
      code: 'not_found',
    });
    await removeGame(user, game._id.toString());
    await restoreGame(user, game._id.toString());
    await expect(restoreGame(user, game._id.toString())).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
