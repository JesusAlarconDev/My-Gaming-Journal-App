import {
  bookmarkSchema,
  gameSchema,
  journalEntrySchema,
  normalizeTitle,
  userSchema,
} from '@game-journal/contracts';
import { z } from 'zod';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { withTestDatabase } from '../test/db';
import {
  insertBookmark,
  insertCapture,
  insertEntry,
  insertGame,
  insertUser,
  newId,
} from '../test/factories';
import { createFakeCaptureStorage } from '../test/fakeCaptureStorage';
import { BookmarkModel, toBookmark } from './Bookmark.model';
import { CaptureModel } from './Capture.model';
import { REMOVED_TTL_SECONDS } from './fields';
import { GameModel, toGame } from './Game.model';
import { JournalEntryModel, toEntry } from './JournalEntry.model';
import { SessionModel } from './Session.model';
import { UserModel, toUser } from './User.model';

withTestDatabase();

const storage = createFakeCaptureStorage();

const INTERNAL_FIELDS = ['_id', '__v', 'deletedAt', 'normalizedTitle', 'deletedWithGame'];

/** What a response would contain: no internal field, no undefined, exactly the contract. */
function expectContract(value: object, schema: z.ZodObject): void {
  for (const field of INTERNAL_FIELDS) expect(value).not.toHaveProperty(field);
  expect(Object.values(value)).not.toContain(undefined);
  expect(z.strictObject(schema.shape).safeParse(value).success).toBe(true);
}

async function duplicateError(write: () => Promise<unknown>): Promise<unknown> {
  try {
    await write();
  } catch (error) {
    return error;
  }
  throw new Error('The write did not fail');
}

describe('the test database', () => {
  it('writes and reads a document', async () => {
    const user = await insertUser({ displayName: 'Robin' });
    expect((await UserModel.findById(user._id).lean())?.displayName).toBe('Robin');
  });
});

describe('indexes', () => {
  it('has a TTL of seven days on removed games and entries', async () => {
    for (const model of [GameModel, JournalEntryModel]) {
      const indexes = await model.listIndexes();
      const ttl = indexes.find((index) => index.expireAfterSeconds !== undefined);
      expect(ttl?.key).toEqual({ deletedAt: 1 });
      expect(ttl?.expireAfterSeconds).toBe(REMOVED_TTL_SECONDS);
      expect(REMOVED_TTL_SECONDS).toBe(604_800);
    }
  });

  it('rejects two live games with the same title for a player', async () => {
    const userId = newId();
    await insertGame(userId, { title: 'Hades' });
    const error = await duplicateError(() => insertGame(userId, { title: 'HADES' }));
    expect(isDuplicateKeyError(error)).toBe(true);
  });

  it('allows a live game with the title of a removed one, and the same title for another player', async () => {
    const userId = newId();
    await insertGame(userId, { title: 'Hades', deletedAt: new Date() });
    await insertGame(userId, { title: 'Hades' });
    await insertGame(newId(), { title: 'Hades' });
    expect(await GameModel.countDocuments({ normalizedTitle: normalizeTitle('Hades') })).toBe(3);
  });

  it('rejects a second live entry for a game, but not next to a removed one', async () => {
    const userId = newId();
    const gameId = newId();
    await insertEntry(userId, gameId, { deletedAt: new Date() });
    await insertEntry(userId, gameId);
    const error = await duplicateError(() => insertEntry(userId, gameId));
    expect(isDuplicateKeyError(error)).toBe(true);
  });

  it('rejects a second bookmark on an entry', async () => {
    const userId = newId();
    const entryId = newId();
    await insertBookmark(userId, entryId);
    const error = await duplicateError(() => insertBookmark(userId, entryId, { color: 'rose' }));
    expect(isDuplicateKeyError(error)).toBe(true);
  });
});

describe('captures (013)', () => {
  it('are looked up by player and by entry', async () => {
    const indexes = await CaptureModel.listIndexes();
    expect(indexes.map((index) => index.name).sort()).toEqual([
      '_id_',
      'captures_by_entry',
      'captures_of_player',
    ]);
  });

  it('start loose, with the time they were uploaded', async () => {
    const capture = await insertCapture(newId());
    expect(capture.entryId).toBeNull();
    expect(capture.createdAt).toBeInstanceOf(Date);
  });
});

describe('users', () => {
  it('rejects two accounts with the same email', async () => {
    await insertUser({ email: 'alex@example.com' });
    const error = await duplicateError(() => insertUser({ email: 'alex@example.com' }));
    expect(isDuplicateKeyError(error)).toBe(true);
  });

  it('lets a user saved before accounts existed, without an email, live next to the others', async () => {
    await UserModel.collection.insertOne({ displayName: 'Old', createdAt: new Date() });
    await UserModel.collection.insertOne({ displayName: 'Older', createdAt: new Date() });
    await insertUser({ email: 'alex@example.com' });
    expect(await UserModel.countDocuments()).toBe(3);
  });

  it('never reads the password hash unless asked to', async () => {
    const user = await insertUser();
    expect(await UserModel.findById(user._id).lean()).not.toHaveProperty('passwordHash');
    expect(
      (await UserModel.findById(user._id).select('+passwordHash').lean())?.passwordHash,
    ).toMatch(/^\$argon2id\$/);
  });
});

describe('sessions', () => {
  it('has a unique refresh token, lookups by previous token and user, and expires on its own', async () => {
    const indexes = await SessionModel.listIndexes();
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));
    expect(byName.sessions_refresh_token_unique).toMatchObject({
      key: { refreshTokenHash: 1 },
      unique: true,
    });
    expect(byName.sessions_previous_token).toMatchObject({
      key: { previousTokenHash: 1 },
      sparse: true,
    });
    expect(byName.sessions_by_user).toMatchObject({ key: { userId: 1 } });
    expect(byName.sessions_expired_ttl).toMatchObject({
      key: { expiresAt: 1 },
      expireAfterSeconds: 0,
    });
  });
});

describe('isDuplicateKeyError', () => {
  it('is false for other errors', () => {
    expect(isDuplicateKeyError(new Error('nope'))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });
});

describe('conversion to contracts', () => {
  it('turns a user into a User', async () => {
    const user = toUser(await insertUser({ preferences: { locale: 'en' } }));
    expectContract(user, userSchema);
    expect(user.preferences).toEqual({ locale: 'en' });
    expect(toUser(await insertUser()).preferences).toEqual({});
    expect(toUser(await insertUser({ email: 'robin@example.com' }))).not.toHaveProperty(
      'passwordHash',
    );
  });

  it('turns a game into a Game, without its player', async () => {
    const doc = await insertGame(newId(), {
      title: 'Hades',
      genres: [{ name: 'Roguelike' }],
    });
    const game = toGame(doc);
    expectContract(game, gameSchema);
    expect(game).toEqual({
      id: doc._id.toString(),
      title: 'Hades',
      source: 'custom',
      platforms: [],
      genres: [{ name: 'Roguelike' }],
    });
    expect(game).not.toHaveProperty('userId');
  });

  it('turns a full entry into a JournalEntry with ISO dates', async () => {
    const userId = newId();
    const gameId = newId();
    const doc = await insertEntry(userId, gameId, {
      rating: 5,
      review: 'Precioso',
      startedAt: new Date('2026-09-02T00:00:00.000Z'),
      categoryRatings: { music: 5 },
      suggestedGames: ['A'],
      captures: [
        { captureId: newId(), publicId: 'test/second' },
        { captureId: newId(), publicId: 'test/first' },
      ],
    });
    const entry = toEntry(doc, storage);
    expectContract(entry, journalEntrySchema);
    expect(entry).toMatchObject({
      id: doc._id.toString(),
      userId: userId.toString(),
      gameId: gameId.toString(),
      startedAt: '2026-09-02T00:00:00.000Z',
      loggedAt: '2026-10-28T21:00:00.000Z',
      categoryRatings: { music: 5 },
    });
    // In the order they are kept, signed by the storage.
    expect(entry.captures).toEqual(
      doc.captures!.map(({ captureId, publicId }) => ({
        id: captureId.toString(),
        ...storage.urls(publicId),
      })),
    );
  });

  it('reads an entry saved before captures existed as one without them', async () => {
    const { insertedId } = await JournalEntryModel.collection.insertOne({
      userId: newId(),
      gameId: newId(),
      status: 'playing',
      images: ['/mock/captures/a-1.svg'],
      loggedAt: new Date(),
      deletedAt: null,
    });
    const doc = await JournalEntryModel.findById(insertedId).lean();
    expect(toEntry(doc!, storage).captures).toEqual([]);
  });

  it('leaves out of an entry what it does not have', async () => {
    const entry = toEntry(await insertEntry(newId(), newId()), storage);
    expectContract(entry, journalEntrySchema);
    expect(Object.keys(entry).sort()).toEqual(
      ['captures', 'gameId', 'id', 'loggedAt', 'status', 'userId'].sort(),
    );
  });

  it('turns a bookmark into a Bookmark', async () => {
    const bookmark = toBookmark(await insertBookmark(newId(), newId(), { style: 'washi' }));
    expectContract(bookmark, bookmarkSchema);
    expect(bookmark.style).toBe('washi');
    expect(await BookmarkModel.countDocuments()).toBe(1);
  });
});

describe('game indexes (012 RF-13)', () => {
  it('makes catalogue games unique by id and the player’s own by title', async () => {
    const userId = newId();
    await insertGame(userId, { title: 'Doom' });
    await insertGame(userId, { title: 'Doom', igdbId: 102 });
    await insertGame(userId, { title: 'Doom', igdbId: 103 });
    expect(
      isDuplicateKeyError(await duplicateError(() => insertGame(userId, { title: 'doom' }))),
    ).toBe(true);
    expect(
      isDuplicateKeyError(
        await duplicateError(() => insertGame(userId, { title: 'Other', igdbId: 102 })),
      ),
    ).toBe(true);
    await insertGame(userId, { title: 'Doom', igdbId: 104, deletedAt: new Date() });
    await insertGame(newId(), { title: 'Doom', igdbId: 102 });
  });

  it('replaces the title index from before the catalogue when connecting', async () => {
    await GameModel.collection.dropIndex('games_live_title_unique');
    await GameModel.collection.createIndex(
      { userId: 1, normalizedTitle: 1 },
      {
        name: 'games_live_title_unique',
        unique: true,
        partialFilterExpression: { deletedAt: { $type: 'null' } },
      },
    );
    await GameModel.syncIndexes();
    const indexes = await GameModel.listIndexes();
    expect(indexes.find((index) => index.name === 'games_live_title_unique')?.key).toEqual({
      userId: 1,
      normalizedTitle: 1,
      igdbId: 1,
    });
    expect(indexes.find((index) => index.name === 'games_live_igdb_unique')?.unique).toBe(true);
  });
});
