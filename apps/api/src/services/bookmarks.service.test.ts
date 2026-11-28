import { BOOKMARK_LIMIT } from '@game-journal/contracts';
import type { Types } from 'mongoose';
import { withTestDatabase } from '../test/db';
import { insertEntry, insertGame, insertUser } from '../test/factories';
import { addBookmark, listBookmarks, removeBookmark, updateBookmark } from './bookmarks.service';

withTestDatabase();

let userId: Types.ObjectId;
let user: string;

beforeEach(async () => {
  userId = (await insertUser())._id;
  user = userId.toString();
});

/** A live entry on a game of its own. */
async function newEntry(title: string, fields = {}): Promise<string> {
  const game = await insertGame(userId, { title });
  return (await insertEntry(userId, game._id, fields))._id.toString();
}

describe('addBookmark', () => {
  it('puts a bookmark on an entry', async () => {
    const entryId = await newEntry('Hades');
    const bookmark = await addBookmark(user, { entryId, style: 'washi', color: 'gold' });
    expect(bookmark).toEqual({
      entryId,
      userId: user,
      style: 'washi',
      color: 'gold',
      createdAt: expect.any(String),
    });
    expect(await listBookmarks(user)).toEqual([bookmark]);
  });

  it('answers not_found for a removed, unknown or malformed entry', async () => {
    const removed = await newEntry('Celeste', { deletedAt: new Date() });
    for (const entryId of [removed, '665f1c2b9a1e4d3f2c1b0a99', 'entry-1']) {
      await expect(
        addBookmark(user, { entryId, style: 'tab', color: 'sage' }),
      ).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });

  it('answers duplicate_bookmark for a second bookmark on the entry', async () => {
    const entryId = await newEntry('Hades');
    await addBookmark(user, { entryId, style: 'tab', color: 'sage' });
    await expect(
      addBookmark(user, { entryId, style: 'ribbon', color: 'rose' }),
    ).rejects.toMatchObject({
      code: 'duplicate_bookmark',
    });
  });

  it(`answers bookmark_limit for bookmark number ${BOOKMARK_LIMIT + 1} (CA-11)`, async () => {
    for (let i = 0; i < BOOKMARK_LIMIT; i++) {
      await addBookmark(user, {
        entryId: await newEntry(`Game ${i}`),
        style: 'tab',
        color: 'sage',
      });
    }
    const entryId = await newEntry('One too many');
    await expect(addBookmark(user, { entryId, style: 'tab', color: 'sage' })).rejects.toMatchObject(
      {
        code: 'bookmark_limit',
      },
    );
  });
});

describe('updateBookmark and removeBookmark', () => {
  it('changes the look, and removes it', async () => {
    const entryId = await newEntry('Hades');
    await addBookmark(user, { entryId, style: 'tab', color: 'sage' });
    expect(await updateBookmark(user, entryId, { style: 'ribbon', color: 'cocoa' })).toMatchObject({
      style: 'ribbon',
      color: 'cocoa',
    });
    await removeBookmark(user, entryId);
    expect(await listBookmarks(user)).toEqual([]);
  });

  it('answers not_found when the entry has no bookmark', async () => {
    const entryId = await newEntry('Hades');
    await expect(
      updateBookmark(user, entryId, { style: 'tab', color: 'sage' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(removeBookmark(user, entryId)).rejects.toMatchObject({ code: 'not_found' });
  });
});
