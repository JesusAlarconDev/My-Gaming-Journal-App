import { MOCK_ENTRIES } from '../../../web/src/services/mock/data/entries';
import { MOCK_GAMES } from '../../../web/src/services/mock/data/games';
import { BookmarkModel } from '../models/Bookmark.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { getUser, updatePreferences } from '../services/users.service';
import { listEntries } from '../services/entries.service';
import { listGames } from '../services/games.service';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame, insertUser } from '../test/factories';
import { runSeed, seedSampleData } from './sampleData';

withTestDatabase();

describe('seedSampleData', () => {
  it('loads the games and entries of the mock, each entry on its game (CA-17)', async () => {
    const user = (await insertUser())._id.toString();
    expect(await seedSampleData(user)).toEqual({
      games: MOCK_GAMES.length,
      entries: MOCK_ENTRIES.length,
    });
    const games = await listGames(user);
    const entries = await listEntries(user);
    expect(games).toHaveLength(MOCK_GAMES.length);
    expect(entries).toHaveLength(MOCK_ENTRIES.length);
    const titles = new Map(games.map((game) => [game.id, game.title]));
    for (const sample of MOCK_ENTRIES) {
      const sampleTitle = MOCK_GAMES.find((game) => game.id === sample.gameId)?.title;
      const entry = entries.find((candidate) => titles.get(candidate.gameId) === sampleTitle);
      expect(entry).toMatchObject({
        status: sample.status,
        loggedAt: sample.loggedAt,
        images: sample.images,
      });
    }
  });

  it('starts over: running it twice leaves the same data, and the preferences stay', async () => {
    const userId = (await insertUser())._id;
    const user = userId.toString();
    await updatePreferences(user, { locale: 'en' });
    const own = await insertGame(userId, { title: 'Mi juego propio' });
    const entry = await insertEntry(userId, own._id);
    await insertBookmark(userId, entry._id);
    await insertGame(userId, { title: 'Eliminado', deletedAt: new Date() });

    await seedSampleData(user);
    await seedSampleData(user);

    expect(await GameModel.countDocuments({ userId })).toBe(MOCK_GAMES.length);
    expect(await JournalEntryModel.countDocuments({ userId })).toBe(MOCK_ENTRIES.length);
    expect(await BookmarkModel.countDocuments({ userId })).toBe(0);
    expect((await listGames(user)).map((game) => game.title)).not.toContain('Mi juego propio');
    expect((await getUser(user)).preferences).toEqual({ locale: 'en' });
  });

  it('does not touch the data of another player', async () => {
    const stranger = (await insertUser({ displayName: 'Stranger' }))._id;
    await insertGame(stranger, { title: 'Ajeno' });
    await seedSampleData((await insertUser())._id.toString());
    expect(await GameModel.countDocuments({ userId: stranger })).toBe(1);
  });
});

describe('runSeed', () => {
  it('refuses to run in production, before connecting', async () => {
    await expect(
      runSeed({
        NODE_ENV: 'production',
        PORT: 3000,
        MONGODB_URI: 'mongodb://never-reached.invalid:27017/journal',
        JWT_SECRET: 'a-test-secret-that-is-long-enough-123',
      }),
    ).rejects.toThrow('The seed never runs with NODE_ENV=production');
  });
});
