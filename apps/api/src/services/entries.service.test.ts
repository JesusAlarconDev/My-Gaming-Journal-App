import type { Types } from 'mongoose';
import { BookmarkModel } from '../models/Bookmark.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { withTestDatabase } from '../test/db';
import { createFakeCaptureStorage } from '../test/fakeCaptureStorage';
import { insertBookmark, insertEntry, insertGame, insertUser, newId } from '../test/factories';
import {
  createEntry,
  listEntries,
  removeEntry,
  restoreEntry,
  updateEntry,
} from './entries.service';
import { removeGame } from './games.service';

withTestDatabase();

const storage = createFakeCaptureStorage();

let userId: Types.ObjectId;
let user: string;
let gameId: string;

beforeEach(async () => {
  userId = (await insertUser())._id;
  user = userId.toString();
  gameId = (await insertGame(userId))._id.toString();
});

describe('listEntries', () => {
  it('answers live entries, newest first', async () => {
    const other = await insertGame(userId, { title: 'Celeste' });
    const third = await insertGame(userId, { title: 'Inside' });
    await insertEntry(userId, other._id, { loggedAt: new Date('2026-01-01T00:00:00.000Z') });
    await insertEntry(userId, third._id, {
      loggedAt: new Date('2026-06-01T00:00:00.000Z'),
      deletedAt: new Date(),
    });
    const newest = await createEntry(storage, user, { gameId, status: 'playing' });
    expect((await listEntries(storage, user)).map((entry) => entry.id)).toEqual([
      newest.id,
      expect.any(String),
    ]);
    expect(await listEntries(storage, user)).toHaveLength(2);
  });
});

describe('createEntry', () => {
  it('adds the logged date, no screenshots and only the fields written', async () => {
    const before = Date.now();
    const entry = await createEntry(storage, user, {
      gameId,
      status: 'completed',
      rating: 4,
      review: '',
      categoryRatings: {},
      startedAt: '2026-09-02T00:00:00.000Z',
    });
    expect(entry).toEqual({
      id: expect.any(String),
      userId: user,
      gameId,
      status: 'completed',
      rating: 4,
      startedAt: '2026-09-02T00:00:00.000Z',
      loggedAt: expect.any(String),
      captures: [],
    });
    expect(Date.parse(entry.loggedAt)).toBeGreaterThanOrEqual(before);
  });

  it('answers not_found for a removed, unknown or malformed game', async () => {
    const removed = await insertGame(userId, { title: 'Celeste', deletedAt: new Date() });
    for (const id of [removed._id.toString(), '665f1c2b9a1e4d3f2c1b0a99', 'game-stardew']) {
      await expect(
        createEntry(storage, user, { gameId: id, status: 'playing' }),
      ).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });

  it('answers duplicate_entry for a second entry of the game', async () => {
    await createEntry(storage, user, { gameId, status: 'playing' });
    await expect(createEntry(storage, user, { gameId, status: 'backlog' })).rejects.toMatchObject({
      code: 'duplicate_entry',
    });
  });

  it('lets only one of two simultaneous entries through (CA-9)', async () => {
    const results = await Promise.allSettled([
      createEntry(storage, user, { gameId, status: 'playing' }),
      createEntry(storage, user, { gameId, status: 'backlog' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.reason).toMatchObject({ code: 'duplicate_entry' });
    expect(await JournalEntryModel.countDocuments()).toBe(1);
  });
});

describe('updateEntry', () => {
  it('replaces what was written and keeps id, game, logged date, screenshots and suggestions', async () => {
    const original = await insertEntry(
      userId,
      (await insertGame(userId, { title: 'Celeste' }))._id,
      {
        review: 'Bonito',
        rating: 3,
        captures: [{ captureId: newId(), publicId: 'test/kept' }],
        suggestedGames: ['A'],
      },
    );
    const updated = await updateEntry(storage, user, original._id.toString(), {
      status: 'completed',
      review: '',
      likedText: 'La música',
    });
    expect(updated).toEqual({
      id: original._id.toString(),
      userId: user,
      gameId: original.gameId.toString(),
      status: 'completed',
      likedText: 'La música',
      loggedAt: original.loggedAt.toISOString(),
      captures: [{ id: original.captures![0]!.captureId.toString(), ...storage.urls('test/kept') }],
      suggestedGames: ['A'],
    });
  });

  it('answers not_found for removed and unknown entries', async () => {
    const removed = await insertEntry(
      userId,
      (await insertGame(userId, { title: 'Celeste' }))._id,
      {
        deletedAt: new Date(),
      },
    );
    for (const id of [removed._id.toString(), '665f1c2b9a1e4d3f2c1b0a99']) {
      await expect(updateEntry(storage, user, id, { status: 'playing' })).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });
});

describe('removeEntry and restoreEntry', () => {
  it('removes the entry and its bookmark, and restores it as it was (CA-13)', async () => {
    const entry = await createEntry(storage, user, { gameId, status: 'playing', review: 'Hola' });
    await insertBookmark(userId, (await JournalEntryModel.findById(entry.id).lean())!._id);
    await removeEntry(user, entry.id);
    expect(await listEntries(storage, user)).toEqual([]);
    expect(await BookmarkModel.countDocuments()).toBe(0);
    expect(await restoreEntry(storage, user, entry.id)).toEqual(entry);
    expect(await BookmarkModel.countDocuments()).toBe(0);
  });

  it('answers not_found when removing or restoring twice', async () => {
    const entry = await createEntry(storage, user, { gameId, status: 'playing' });
    await expect(restoreEntry(storage, user, entry.id)).rejects.toMatchObject({
      code: 'not_found',
    });
    await removeEntry(user, entry.id);
    await expect(removeEntry(user, entry.id)).rejects.toMatchObject({ code: 'not_found' });
    await restoreEntry(storage, user, entry.id);
    await expect(restoreEntry(storage, user, entry.id)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('answers not_found when its game was removed afterwards (CA-14)', async () => {
    const entry = await createEntry(storage, user, { gameId, status: 'playing' });
    await removeEntry(user, entry.id);
    await removeGame(user, gameId);
    await expect(restoreEntry(storage, user, entry.id)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('answers duplicate_entry when the game has another entry by now (CA-14)', async () => {
    const entry = await createEntry(storage, user, { gameId, status: 'playing' });
    await removeEntry(user, entry.id);
    await createEntry(storage, user, { gameId, status: 'backlog' });
    await expect(restoreEntry(storage, user, entry.id)).rejects.toMatchObject({
      code: 'duplicate_entry',
    });
  });
});
