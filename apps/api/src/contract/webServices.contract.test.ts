import { BOOKMARK_LIMIT, type Locale } from '@game-journal/contracts';
import { Types } from 'mongoose';
import { isServiceError, type ServiceErrorCode } from '../../../web/src/services/errors';
import type { Services } from '../../../web/src/services/types';
import { testPlayer, withTestPlayer } from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame } from '../test/factories';
import { startWebServices, type WebServices } from '../test/webServices';

/*
 * The contract between the web and the API: the web's own HTTP services, as the app uses them,
 * against the real API on a local port. Every error is checked with the web's `isServiceError`, as
 * the views do.
 */

withTestDatabase();
withTestPlayer();

let web: WebServices;
let services: Services;

beforeAll(async () => {
  web = await startWebServices();
  services = web.services;
});

afterAll(async () => {
  await web.close();
});

async function expectCode(promise: Promise<unknown>, code: ServiceErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(isServiceError(error, code)).toBe(true);
}

describe('the web services against the API: reading', () => {
  it('reads the player, the games and the entries stored in the database', async () => {
    const userId = await testPlayer();
    const hades = await insertGame(userId, {
      title: 'Hades',
      platforms: ['PC'],
      genres: ['Roguelike'],
    });
    const entry = await insertEntry(userId, hades._id, { status: 'completed', rating: 5 });

    expect(await services.users.getCurrentUser()).toEqual({
      id: userId.toString(),
      email: 'default@example.com',
      displayName: 'Alex',
      preferences: {},
      createdAt: expect.any(String),
    });
    expect(await services.games.listGames()).toEqual([
      { id: hades._id.toString(), title: 'Hades', platforms: ['PC'], genres: ['Roguelike'] },
    ]);
    expect(await services.journal.listEntries()).toEqual([
      {
        id: entry._id.toString(),
        userId: userId.toString(),
        gameId: hades._id.toString(),
        status: 'completed',
        rating: 5,
        loggedAt: '2026-10-28T21:00:00.000Z',
        images: [],
      },
    ]);
  });
});

describe('the web services against the API: entries', () => {
  it('creates an entry, and refuses a second one for the same game', async () => {
    const game = await insertGame(await testPlayer());
    const gameId = game._id.toString();

    const entry = await services.journal.createEntry({ gameId, status: 'playing', rating: 4 });
    expect(entry).toMatchObject({ gameId, status: 'playing', rating: 4, images: [] });
    expect(await services.journal.listEntries()).toEqual([entry]);

    await expectCode(
      services.journal.createEntry({ gameId, status: 'completed' }),
      'duplicate_entry',
    );
  });

  it('updates an entry, and a field left empty disappears', async () => {
    const game = await insertGame(await testPlayer());
    const entry = await services.journal.createEntry({
      gameId: game._id.toString(),
      status: 'playing',
      review: 'So far, so good',
    });

    const updated = await services.journal.updateEntry(entry.id, {
      status: 'completed',
      rating: 5,
    });
    expect(updated).toMatchObject({ id: entry.id, status: 'completed', rating: 5 });
    expect(updated).not.toHaveProperty('review');
    expect(updated.loggedAt).toBe(entry.loggedAt);
  });

  it('removes an entry and brings it back as it was', async () => {
    const game = await insertGame(await testPlayer());
    const entry = await services.journal.createEntry({
      gameId: game._id.toString(),
      status: 'playing',
    });

    await expect(services.journal.deleteEntry(entry.id)).resolves.toBeUndefined();
    expect(await services.journal.listEntries()).toEqual([]);
    expect(await services.journal.restoreEntry(entry.id)).toEqual(entry);
    expect(await services.journal.listEntries()).toEqual([entry]);
  });
});

describe('the web services against the API: games', () => {
  it('removes a game with its entry and brings both back with the same ids', async () => {
    const userId = await testPlayer();
    const game = await insertGame(userId, { title: 'Celeste' });
    const entry = await insertEntry(userId, game._id);
    const gameId = game._id.toString();
    const entryId = entry._id.toString();

    await expect(services.games.deleteGame(gameId)).resolves.toBeUndefined();
    expect(await services.games.listGames()).toEqual([]);
    expect(await services.journal.listEntries()).toEqual([]);

    expect((await services.games.restoreGame(gameId)).id).toBe(gameId);
    expect((await services.games.listGames()).map((g) => g.id)).toEqual([gameId]);
    expect((await services.journal.listEntries()).map((e) => e.id)).toEqual([entryId]);
  });

  it('gives back the game that already has a title, ignoring case, accents and spaces', async () => {
    const game = await insertGame(await testPlayer(), { title: 'Hades' });
    expect((await services.games.createGame('  hádes ')).id).toBe(game._id.toString());
    expect(await services.games.listGames()).toHaveLength(1);

    const created = await services.games.createGame('Mi juego raro');
    expect(created).toMatchObject({ title: 'Mi juego raro', platforms: [], genres: [] });
    expect(await services.games.listGames()).toHaveLength(2);
  });

  it('finds no game for an id that does not exist or is not an id at all', async () => {
    await insertGame(await testPlayer());
    expect(await services.games.getGame(new Types.ObjectId().toString())).toBeUndefined();
    expect(await services.games.getGame('not-an-id')).toBeUndefined();
  });
});

describe('the web services against the API: bookmarks and language', () => {
  it('puts, changes and removes a bookmark, and refuses one more than the limit', async () => {
    const userId = await testPlayer();
    const entries = await Promise.all(
      Array.from({ length: BOOKMARK_LIMIT + 1 }, async (_, i) => {
        const game = await insertGame(userId, { title: `Game ${i}` });
        return insertEntry(userId, game._id);
      }),
    );
    const first = entries[0]!._id.toString();

    const added = await services.bookmarks.addBookmark(first, { style: 'ribbon', color: 'sage' });
    expect(added).toMatchObject({ entryId: first, style: 'ribbon', color: 'sage' });
    expect(
      await services.bookmarks.updateBookmark(first, { style: 'washi', color: 'gold' }),
    ).toMatchObject({ entryId: first, style: 'washi', color: 'gold' });
    await expect(services.bookmarks.removeBookmark(first)).resolves.toBeUndefined();
    expect(await services.bookmarks.listBookmarks()).toEqual([]);

    for (const entry of entries.slice(0, BOOKMARK_LIMIT)) await insertBookmark(userId, entry._id);
    await expectCode(
      services.bookmarks.addBookmark(entries[BOOKMARK_LIMIT]!._id.toString(), {
        style: 'tab',
        color: 'rose',
      }),
      'bookmark_limit',
    );
  });

  it('saves the language, and refuses one that does not exist', async () => {
    expect((await services.users.updatePreferences({ locale: 'en' })).preferences).toEqual({
      locale: 'en',
    });
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
    await expectCode(services.users.updatePreferences({ locale: 'fr' as Locale }), 'invalid');
  });
});
