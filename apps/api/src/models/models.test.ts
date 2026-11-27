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
import { insertBookmark, insertEntry, insertGame, insertUser, newId } from '../test/factories';
import { BookmarkModel, toBookmark } from './Bookmark.model';
import { REMOVED_TTL_SECONDS } from './fields';
import { GameModel, toGame } from './Game.model';
import { JournalEntryModel, toEntry } from './JournalEntry.model';
import { UserModel, toUser } from './User.model';

withTestDatabase();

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
  });

  it('turns a game into a Game, without its player', async () => {
    const doc = await insertGame(newId(), { title: 'Hades', genres: ['Roguelike'] });
    const game = toGame(doc);
    expectContract(game, gameSchema);
    expect(game).toEqual({
      id: doc._id.toString(),
      title: 'Hades',
      platforms: [],
      genres: ['Roguelike'],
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
      images: ['/mock/captures/a-1.svg'],
    });
    const entry = toEntry(doc);
    expectContract(entry, journalEntrySchema);
    expect(entry).toMatchObject({
      id: doc._id.toString(),
      userId: userId.toString(),
      gameId: gameId.toString(),
      startedAt: '2026-09-02T00:00:00.000Z',
      loggedAt: '2026-10-28T21:00:00.000Z',
      categoryRatings: { music: 5 },
    });
  });

  it('leaves out of an entry what it does not have', async () => {
    const entry = toEntry(await insertEntry(newId(), newId()));
    expectContract(entry, journalEntrySchema);
    expect(Object.keys(entry).sort()).toEqual(
      ['gameId', 'id', 'images', 'loggedAt', 'status', 'userId'].sort(),
    );
  });

  it('turns a bookmark into a Bookmark', async () => {
    const bookmark = toBookmark(await insertBookmark(newId(), newId(), { style: 'washi' }));
    expectContract(bookmark, bookmarkSchema);
    expect(bookmark.style).toBe('washi');
    expect(await BookmarkModel.countDocuments()).toBe(1);
  });
});
