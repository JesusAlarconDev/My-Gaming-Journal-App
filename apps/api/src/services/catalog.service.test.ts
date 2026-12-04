import type { Types } from 'mongoose';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { withTestDatabase } from '../test/db';
import { insertEntry, insertGame, insertUser } from '../test/factories';
import { createFakeCaptureStorage } from '../test/fakeCaptureStorage';
import { createFakeCatalog } from '../test/fakeCatalog';
import { getCatalogGame, searchCatalog } from './catalog.service';
import { createEntryFromCatalog } from './entries.service';
import {
  CATALOG_COPY_MAX_AGE_MS,
  addFromCatalog,
  createGame,
  getGame,
  listGames,
  removeGame,
  restoreGame,
} from './games.service';

withTestDatabase();

const catalog = createFakeCatalog();
const storage = createFakeCaptureStorage();
const DAY = 86_400_000;

let userId: Types.ObjectId;
let user: string;

beforeEach(async () => {
  catalog.reset();
  userId = (await insertUser())._id;
  user = userId.toString();
});

describe('searching the catalogue (012 CA 9)', () => {
  it('marks only the player’s live games', async () => {
    const owned = await addFromCatalog(catalog, user, 102);
    const removed = await addFromCatalog(catalog, user, 103);
    await removeGame(user, removed.id);
    await addFromCatalog(catalog, (await insertUser())._id.toString(), 103);

    const hits = await searchCatalog(catalog, user, 'doom');
    expect(hits.map((hit) => [hit.igdbId, hit.collectionGameId])).toEqual([
      [102, owned.id],
      [103, undefined],
    ]);
  });

  it('answers not_found for a game the catalogue does not have', async () => {
    await expect(getCatalogGame(catalog, user, 999)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('answers provider_unavailable when the catalogue is down', async () => {
    catalog.down = true;
    for (const ask of [searchCatalog(catalog, user, 'doom'), getCatalogGame(catalog, user, 101)]) {
      await expect(ask).rejects.toMatchObject({ code: 'provider_unavailable' });
    }
  });
});

describe('adding a catalogue game (012 CA 10, CA 11, CA 12)', () => {
  it('keeps a copy of its page, without an entry', async () => {
    const game = await addFromCatalog(catalog, user, 101);
    expect(game).toMatchObject({
      title: 'Hollow Knight',
      source: 'igdb',
      igdbId: 101,
      releaseYear: 2017,
      genres: [{ slug: 'platform', name: 'Platform' }],
    });
    const page = await getGame(catalog, user, game.id);
    expect(page.details).toEqual(catalog.games[0]!.details);
    expect((await GameModel.findById(game.id).lean())?.catalogFetchedAt).toBeInstanceOf(Date);
    expect(await JournalEntryModel.countDocuments()).toBe(0);
  });

  it('answers duplicate_game the second time, also when both requests arrive together', async () => {
    const results = await Promise.allSettled([
      addFromCatalog(catalog, user, 101),
      addFromCatalog(catalog, user, 101),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { code: 'duplicate_game' },
    });
    await expect(addFromCatalog(catalog, user, 101)).rejects.toMatchObject({
      code: 'duplicate_game',
    });
    expect(await GameModel.countDocuments({ userId })).toBe(1);
  });

  it('lets two catalogue games and one of the player’s own share a title', async () => {
    await addFromCatalog(catalog, user, 102);
    await addFromCatalog(catalog, user, 103);
    const own = await createGame(user, 'doom');
    expect(own).toMatchObject({ created: true, game: { source: 'custom' } });
    expect(await createGame(user, 'DOOM')).toMatchObject({ created: false, game: own.game });
    expect(await listGames(user)).toHaveLength(3);
  });

  it('answers not_found for an unknown id and adds nothing when the catalogue is down', async () => {
    await expect(addFromCatalog(catalog, user, 999)).rejects.toMatchObject({ code: 'not_found' });
    catalog.down = true;
    await expect(addFromCatalog(catalog, user, 101)).rejects.toMatchObject({
      code: 'provider_unavailable',
    });
    expect(await GameModel.countDocuments()).toBe(0);
  });
});

describe('bringing a copy up to date (012 CA 18)', () => {
  async function addedDaysAgo(days: number): Promise<string> {
    const { id } = await addFromCatalog(catalog, user, 101);
    await GameModel.updateOne(
      { _id: id },
      { $set: { catalogFetchedAt: new Date(Date.now() - days * DAY) } },
    );
    catalog.calls = [];
    return id;
  }

  it('reads an old copy again, removing what the catalogue no longer says', async () => {
    const id = await addedDaysAgo(8);
    const changed = { ...catalog.games[0]! };
    delete changed.coverUrl;
    catalog.games[0] = { ...changed, title: 'Hollow Knight: Voidheart' };

    const page = await getGame(catalog, user, id);
    expect(page.title).toBe('Hollow Knight: Voidheart');
    expect(page).not.toHaveProperty('coverUrl');
    expect(catalog.calls).toEqual(['game:101']);
    const stored = await GameModel.findById(id).lean();
    expect(Date.now() - stored!.catalogFetchedAt!.getTime()).toBeLessThan(CATALOG_COPY_MAX_AGE_MS);
  });

  it('does not ask for a recent copy, nor for a game of the player’s own', async () => {
    const id = await addedDaysAgo(1);
    await getGame(catalog, user, id);
    const own = await insertGame(userId, { title: 'Mio' });
    await getGame(catalog, user, own._id.toString());
    expect(catalog.calls).toEqual([]);
  });

  it.each(['down', 'gone'])('keeps the copy when the catalogue is %s', async (reason) => {
    const id = await addedDaysAgo(8);
    if (reason === 'down') catalog.down = true;
    else catalog.games = [];
    expect((await getGame(catalog, user, id)).title).toBe('Hollow Knight');
  });

  it('is never done by the list', async () => {
    await addedDaysAgo(8);
    const [game] = await listGames(user);
    expect(game).not.toHaveProperty('details');
    expect(catalog.calls).toEqual([]);
  });
});

describe('restoring a removed catalogue game (012 CA 20)', () => {
  it('answers duplicate_game when it was added again', async () => {
    const first = await addFromCatalog(catalog, user, 101);
    await removeGame(user, first.id);
    await addFromCatalog(catalog, user, 101);
    await expect(restoreGame(user, first.id)).rejects.toMatchObject({ code: 'duplicate_game' });
  });

  it('is not stopped by another game with the same title', async () => {
    const own = await createGame(user, 'Doom');
    await removeGame(user, own.game.id);
    const catalogued = await addFromCatalog(catalog, user, 102);
    await expect(restoreGame(user, own.game.id)).resolves.toMatchObject({ source: 'custom' });
    await removeGame(user, catalogued.id);
    await addFromCatalog(catalog, user, 103);
    await expect(restoreGame(user, catalogued.id)).resolves.toMatchObject({ igdbId: 102 });
  });
});

describe('writing the entry of a catalogue game (012 CA 23, CA 24)', () => {
  const written = { status: 'completed', rating: 5 } as const;

  it('adds the game and its entry together', async () => {
    const { game, entry } = await createEntryFromCatalog(catalog, storage, user, {
      igdbId: 101,
      ...written,
    });
    expect(game).toMatchObject({ igdbId: 101, title: 'Hollow Knight' });
    expect(entry).toMatchObject({ gameId: game.id, ...written, captures: [] });
    expect(await listGames(user)).toEqual([game]);
  });

  it('uses the game already in the collection, without asking the catalogue', async () => {
    const owned = await addFromCatalog(catalog, user, 101);
    catalog.down = true;
    const { game, entry } = await createEntryFromCatalog(catalog, storage, user, {
      igdbId: 101,
      ...written,
    });
    expect(game.id).toBe(owned.id);
    expect(entry.gameId).toBe(owned.id);
    expect(await GameModel.countDocuments()).toBe(1);
  });

  it('answers duplicate_entry when the game has one, creating nothing', async () => {
    const owned = await addFromCatalog(catalog, user, 101);
    await insertEntry(userId, (await GameModel.findById(owned.id).lean())!._id);
    await expect(
      createEntryFromCatalog(catalog, storage, user, { igdbId: 101, ...written }),
    ).rejects.toMatchObject({ code: 'duplicate_entry' });
    expect(await JournalEntryModel.countDocuments()).toBe(1);
  });

  it('leaves no game behind when the entry cannot be written', async () => {
    const failure = vi
      .spyOn(JournalEntryModel, 'create')
      .mockRejectedValueOnce(new Error('no space left'));
    await expect(
      createEntryFromCatalog(catalog, storage, user, { igdbId: 101, ...written }),
    ).rejects.toThrow('no space left');
    failure.mockRestore();
    expect(await GameModel.countDocuments()).toBe(0);
  });

  it('writes nothing when the catalogue is down', async () => {
    catalog.down = true;
    await expect(
      createEntryFromCatalog(catalog, storage, user, { igdbId: 101, ...written }),
    ).rejects.toMatchObject({ code: 'provider_unavailable' });
    expect(await GameModel.countDocuments()).toBe(0);
    expect(await JournalEntryModel.countDocuments()).toBe(0);
  });

  it('writes one entry when two requests arrive together', async () => {
    const results = await Promise.allSettled([
      createEntryFromCatalog(catalog, storage, user, { igdbId: 101, ...written }),
      createEntryFromCatalog(catalog, storage, user, { igdbId: 101, ...written }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { code: 'duplicate_entry' },
    });
    expect(await GameModel.countDocuments()).toBe(1);
    expect(await JournalEntryModel.countDocuments()).toBe(1);
  });
});
