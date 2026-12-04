import { normalizeTitle } from '@game-journal/contracts';
import { Types } from 'mongoose';
import { BookmarkModel, type BookmarkDoc } from '../models/Bookmark.model';
import { CaptureModel, type CaptureDoc } from '../models/Capture.model';
import { GameModel, type GameDoc } from '../models/Game.model';
import { JournalEntryModel, type JournalEntryDoc } from '../models/JournalEntry.model';
import { UserModel, type UserDoc } from '../models/User.model';
import { hashPassword } from '../services/passwords';

/** Documents written straight to the database, to set up a test without going through the API. */

/** The password of every user `insertUser` creates (unless the test gives another hash). */
export const TEST_PASSWORD = 'Cozy-journal-2026';

let testPasswordHash: Promise<string> | undefined;

/** Hashed once per test file: Argon2 is slow on purpose. */
export function hashedTestPassword(): Promise<string> {
  testPasswordHash ??= hashPassword(TEST_PASSWORD);
  return testPasswordHash;
}

let userCount = 0;

export async function insertUser(fields: Partial<UserDoc> = {}): Promise<UserDoc> {
  userCount += 1;
  const doc = await UserModel.create({
    displayName: 'Alex',
    email: `player${userCount}@example.com`,
    passwordHash: await hashedTestPassword(),
    ...fields,
  });
  return doc.toObject();
}

export async function insertGame(
  userId: Types.ObjectId,
  fields: Partial<GameDoc> = {},
): Promise<GameDoc> {
  const title = fields.title ?? 'Hades';
  const doc = await GameModel.create({
    userId,
    title,
    normalizedTitle: normalizeTitle(title),
    ...fields,
  });
  return doc.toObject();
}

export async function insertEntry(
  userId: Types.ObjectId,
  gameId: Types.ObjectId,
  fields: Partial<JournalEntryDoc> = {},
): Promise<JournalEntryDoc> {
  const doc = await JournalEntryModel.create({
    userId,
    gameId,
    status: 'playing',
    loggedAt: new Date('2026-10-28T21:00:00.000Z'),
    ...fields,
  });
  return doc.toObject();
}

export async function insertBookmark(
  userId: Types.ObjectId,
  entryId: Types.ObjectId,
  fields: Partial<BookmarkDoc> = {},
): Promise<BookmarkDoc> {
  const doc = await BookmarkModel.create({
    userId,
    entryId,
    style: 'ribbon',
    color: 'sage',
    ...fields,
  });
  return doc.toObject();
}

let captureCount = 0;

/** A capture, loose unless the test says which entry it belongs to. */
export async function insertCapture(
  userId: Types.ObjectId,
  fields: Partial<CaptureDoc> = {},
): Promise<CaptureDoc> {
  captureCount += 1;
  const doc = await CaptureModel.create({
    userId,
    publicId: `test/inserted-${captureCount}`,
    width: 1920,
    height: 1080,
    bytes: 1000,
    ...fields,
  });
  return doc.toObject();
}

export function newId(): Types.ObjectId {
  return new Types.ObjectId();
}
