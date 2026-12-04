import { BOOKMARK_LIMIT, CAPTURE_MAX_BYTES, type Locale } from '@game-journal/contracts';
import { Types } from 'mongoose';
import { isServiceError, type ServiceErrorCode } from '../../../web/src/services/errors';
import type { Services } from '../../../web/src/services/types';
import { withTestDatabase } from '../test/db';
import { insertBookmark, insertEntry, insertGame } from '../test/factories';
import { jpeg, png } from '../test/images';
import {
  CONTRACT_PASSWORD,
  startWebServices,
  type Browser,
  type WebServices,
} from '../test/webServices';

/*
 * The contract between the web and the API: the web's own HTTP services, as the app uses them,
 * against the real API on a local port. Every error is checked with the web's `isServiceError`, as
 * the views do.
 */

withTestDatabase();

let web: WebServices;
let browser: Browser;
let services: Services;

beforeAll(async () => {
  web = await startWebServices();
});

// Every test opens a new browser, signed out; the database is emptied before each one.
beforeEach(() => {
  browser = web.browser();
  services = browser.services;
});

afterEach(() => vi.useRealTimers());

/** Signs up through the web, as the player would, and answers the new player's id. */
async function testPlayer() {
  return (await browser.signUp()).objectId;
}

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
      genres: [{ name: 'Roguelike' }],
    });
    const entry = await insertEntry(userId, hades._id, { status: 'completed', rating: 5 });

    expect(await services.users.getCurrentUser()).toEqual({
      id: userId.toString(),
      email: expect.stringMatching(/@example\.com$/),
      displayName: 'Alex',
      preferences: {},
      createdAt: expect.any(String),
    });
    expect(await services.games.listGames()).toEqual([
      {
        id: hades._id.toString(),
        title: 'Hades',
        source: 'custom',
        platforms: ['PC'],
        genres: [{ name: 'Roguelike' }],
      },
    ]);
    expect(await services.journal.listEntries()).toEqual([
      {
        id: entry._id.toString(),
        userId: userId.toString(),
        gameId: hades._id.toString(),
        status: 'completed',
        rating: 5,
        loggedAt: '2026-10-28T21:00:00.000Z',
        captures: [],
      },
    ]);
  });
});

describe('the web services against the API: entries', () => {
  it('creates an entry, and refuses a second one for the same game', async () => {
    const game = await insertGame(await testPlayer());
    const gameId = game._id.toString();

    const entry = await services.journal.createEntry({ gameId, status: 'playing', rating: 4 });
    expect(entry).toMatchObject({ gameId, status: 'playing', rating: 4, captures: [] });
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
    await testPlayer();
    expect((await services.users.updatePreferences({ locale: 'en' })).preferences).toEqual({
      locale: 'en',
    });
    expect((await services.users.getCurrentUser()).preferences).toEqual({ locale: 'en' });
    await expectCode(services.users.updatePreferences({ locale: 'fr' as Locale }), 'invalid');
  });
});

describe('the web services against the API: accounts and sessions (CA 23)', () => {
  it('signs up, and the account is the player of every request, with its email', async () => {
    const user = await services.auth.register({
      email: ' Robin@Example.com ',
      password: CONTRACT_PASSWORD,
      displayName: 'Robin',
    });
    expect(user).toMatchObject({ email: 'robin@example.com', displayName: 'Robin' });
    expect(await services.users.getCurrentUser()).toEqual(user);
    expect(await services.games.listGames()).toEqual([]);
  });

  it('refuses a second account with the same email', async () => {
    await browser.signUp('robin@example.com');
    const other = web.browser();
    await expectCode(
      other.services.auth.register({
        email: 'ROBIN@example.com',
        password: CONTRACT_PASSWORD,
        displayName: 'Robin',
      }),
      'email_taken',
    );
  });

  it('signs in with the right password only', async () => {
    const user = await browser.signUp('robin@example.com');
    const other = web.browser().services;
    await expectCode(
      other.auth.login({ email: 'robin@example.com', password: 'Wrong-pass-1' }),
      'invalid_credentials',
    );
    expect(
      await other.auth.login({ email: 'robin@example.com', password: CONTRACT_PASSWORD }),
    ).toMatchObject({ id: user.id });
    expect((await other.users.getCurrentUser()).id).toBe(user.id);
  });

  it('restores the session with the cookie the browser kept, and not without it', async () => {
    const user = await browser.signUp();
    // The same browser, after a reload: the access token is gone, the cookie is not.
    const reloaded = web.browser(browser.cookies).services;
    expect(await reloaded.auth.restoreSession()).toMatchObject({ id: user.id });
    expect((await reloaded.users.getCurrentUser()).id).toBe(user.id);

    expect(await web.browser().services.auth.restoreSession()).toBeUndefined();
  });

  it('renews an expired access token on its own (CA 16)', async () => {
    const user = await browser.signUp();
    const before = browser.cookies.refreshToken;
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * 60 * 1000 });
    expect((await services.users.getCurrentUser()).id).toBe(user.id);
    expect(browser.cookies.refreshToken).toBeDefined();
    expect(browser.cookies.refreshToken).not.toBe(before);
  });

  it('signs out: the session cannot be restored nor used', async () => {
    await browser.signUp();
    await services.auth.logout();
    expect(browser.cookies.refreshToken).toBeUndefined();
    expect(await web.browser(browser.cookies).services.auth.restoreSession()).toBeUndefined();
    await expectCode(services.games.listGames(), 'unauthorized');
  });

  it('signs out everywhere: other browsers of the player lose their session', async () => {
    const user = await browser.signUp('robin@example.com');
    const elsewhere = web.browser();
    await elsewhere.services.auth.login({ email: user.email, password: CONTRACT_PASSWORD });
    await services.auth.logoutAll();
    await expectCode(elsewhere.services.games.listGames(), 'unauthorized');
    await expectCode(services.games.listGames(), 'unauthorized');
  });

  it('changes the password: this browser stays in, the others are out, and the new one works', async () => {
    const user = await browser.signUp('robin@example.com');
    const elsewhere = web.browser();
    await elsewhere.services.auth.login({ email: user.email, password: CONTRACT_PASSWORD });
    await expectCode(
      services.auth.changePassword({
        currentPassword: 'Wrong-pass-1',
        newPassword: 'New-pass-2026',
      }),
      'invalid_credentials',
    );

    await services.auth.changePassword({
      currentPassword: CONTRACT_PASSWORD,
      newPassword: 'New-pass-2026',
    });
    expect((await services.users.getCurrentUser()).id).toBe(user.id);
    await expectCode(elsewhere.services.games.listGames(), 'unauthorized');

    const fresh = web.browser().services;
    await expectCode(
      fresh.auth.login({ email: user.email, password: CONTRACT_PASSWORD }),
      'invalid_credentials',
    );
    expect(await fresh.auth.login({ email: user.email, password: 'New-pass-2026' })).toMatchObject({
      id: user.id,
    });
  });

  it('two players never see nor touch each other’s data (CA 11)', async () => {
    const robin = await browser.signUp('robin@example.com');
    const game = await insertGame(robin.objectId, { title: 'Hades' });
    const entry = await insertEntry(robin.objectId, game._id);
    await insertBookmark(robin.objectId, entry._id);
    const gameId = game._id.toString();
    const entryId = entry._id.toString();

    const alex = web.browser();
    await alex.signUp('alex@example.com');
    const them = alex.services;
    expect(await them.games.listGames()).toEqual([]);
    expect(await them.journal.listEntries()).toEqual([]);
    expect(await them.bookmarks.listBookmarks()).toEqual([]);
    expect(await them.games.getGame(gameId)).toBeUndefined();
    await expectCode(them.games.deleteGame(gameId), 'not_found');
    await expectCode(them.journal.updateEntry(entryId, { status: 'completed' }), 'not_found');
    await expectCode(them.journal.deleteEntry(entryId), 'not_found');
    await expectCode(them.bookmarks.removeBookmark(entryId), 'not_found');
    // The same title is theirs to have too.
    expect((await them.games.createGame('Hades')).id).not.toBe(gameId);

    expect((await services.games.listGames()).map((g) => g.id)).toEqual([gameId]);
    expect(await services.bookmarks.listBookmarks()).toHaveLength(1);
  });

  it('without signing in, nothing is answered', async () => {
    await expectCode(services.games.listGames(), 'unauthorized');
    await expectCode(services.users.getCurrentUser(), 'unauthorized');
  });
});

describe('the web services against the API: the catalogue (012)', () => {
  beforeEach(async () => {
    web.catalog.reset();
    await browser.signUp();
  });

  it('searches, reads a page and adds the game, once', async () => {
    const hits = await services.catalog.search('hollow');
    expect(hits).toEqual([
      expect.objectContaining({ igdbId: 101, title: 'Hollow Knight', releaseYear: 2017 }),
    ]);
    expect(await services.catalog.getGame(101)).toMatchObject({ title: 'Hollow Knight' });
    expect(await services.catalog.getGame(999)).toBeUndefined();

    const game = await services.games.addFromCatalog(101);
    expect(game).toMatchObject({ source: 'igdb', igdbId: 101 });
    await expectCode(services.games.addFromCatalog(101), 'duplicate_game');
    expect(await services.games.listGames()).toEqual([game]);
    expect((await services.games.getGame(game.id))?.details.developers).toEqual(['Team Cherry']);
    expect((await services.catalog.getGame(101))?.collectionGameId).toBe(game.id);
    expect((await services.catalog.search('hollow'))[0]?.collectionGameId).toBe(game.id);
  });

  it('writes the entry of a catalogue game, adding it', async () => {
    const { game, entry } = await services.journal.createEntryFromCatalog(103, {
      status: 'playing',
      rating: 4,
    });
    expect(entry.gameId).toBe(game.id);
    expect(await services.games.listGames()).toEqual([game]);
    expect(await services.journal.listEntries()).toEqual([entry]);
    await expectCode(
      services.journal.createEntryFromCatalog(103, { status: 'playing' }),
      'duplicate_entry',
    );
  });

  it('says when the catalogue does not answer, and the collection still works', async () => {
    web.catalog.down = true;
    await expectCode(services.catalog.search('doom'), 'provider_unavailable');
    await expectCode(services.catalog.getGame(101), 'provider_unavailable');
    await expectCode(services.games.addFromCatalog(101), 'provider_unavailable');
    expect(await services.games.listGames()).toEqual([]);
  });

  it('refuses a search that is too short', async () => {
    await expectCode(services.catalog.search('a'), 'invalid');
  });
});

describe('the web services against the API: captures (013)', () => {
  let gameId: string;

  beforeEach(async () => {
    web.captures.reset();
    web.catalog.reset();
    gameId = (await insertGame(await testPlayer()))._id.toString();
  });

  /** What the browser hands over: a Blob that says its type. */
  const picture = (bytes: Buffer = png(), type = 'image/png') =>
    new Blob([new Uint8Array(bytes)], { type });
  const upload = () => services.captures.upload(picture());

  it('uploads, writes them in an entry, reads, reorders and removes one', async () => {
    const first = await upload();
    const second = await services.captures.upload(picture(jpeg(), 'image/jpeg'));
    expect(first).toEqual({
      id: expect.any(String),
      url: expect.stringContaining('size=full'),
      thumbUrl: expect.stringContaining('size=thumb'),
    });
    expect(web.captures.files.size).toBe(2);

    const entry = await services.journal.createEntry({
      gameId,
      status: 'playing',
      captureIds: [first.id, second.id],
    });
    expect(entry.captures).toEqual([first, second]);
    expect(await services.journal.listEntries()).toEqual([entry]);

    const reordered = await services.journal.updateEntry(entry.id, {
      status: 'playing',
      captureIds: [second.id, first.id],
    });
    expect(reordered.captures).toEqual([second, first]);
    // Without the list, they stay as they are.
    const untouched = await services.journal.updateEntry(entry.id, { status: 'completed' });
    expect(untouched.captures).toEqual([second, first]);

    const without = await services.journal.removeCapture(entry.id, second.id);
    expect(without.captures).toEqual([first]);
    expect(await services.journal.listEntries()).toEqual([without]);
    expect(web.captures.removed).toHaveLength(1);
    await expectCode(services.journal.removeCapture(entry.id, second.id), 'not_found');
  });

  it('writes them with the entry of a catalogue game', async () => {
    const capture = await upload();
    const { entry } = await services.journal.createEntryFromCatalog(103, {
      status: 'playing',
      captureIds: [capture.id],
    });
    expect(entry.captures).toEqual([capture]);
  });

  it('says what is wrong with an upload, with the codes the web knows', async () => {
    await expectCode(
      services.captures.upload(picture(Buffer.from('not a picture'))),
      'unsupported_image',
    );
    await expectCode(services.captures.upload(picture(png(), 'image/gif')), 'unsupported_image');
    // The API answers before reading it all: the web must still get its code, not a network error.
    await expectCode(
      services.captures.upload(picture(Buffer.alloc(CAPTURE_MAX_BYTES + 1))),
      'image_too_large',
    );
    web.captures.down = true;
    await expectCode(upload(), 'storage_unavailable');
    expect(web.captures.files.size).toBe(0);
  });

  it('points at the capture that is not available by its position, and writes nothing', async () => {
    const capture = await upload();
    const error: unknown = await services.journal
      .createEntry({
        gameId,
        status: 'playing',
        captureIds: [capture.id, new Types.ObjectId().toString()],
      })
      .catch((reason: unknown) => reason);

    expect(isServiceError(error, 'invalid') && error.details?.map(({ field }) => field)).toEqual([
      'captureIds.1',
    ]);
    expect(await services.journal.listEntries()).toEqual([]);
  });

  it('sends the same picture again after renewing an expired access token', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * 60 * 1000 });
    await upload();
    expect([...web.captures.files.values()]).toEqual([png()]);
  });
});
