import mongoose from 'mongoose';
import { BookmarkModel } from '../models/Bookmark.model';
import { CaptureModel } from '../models/Capture.model';
import { GameModel } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { SessionModel } from '../models/Session.model';
import { UserModel } from '../models/User.model';

const MODELS = [UserModel, GameModel, JournalEntryModel, BookmarkModel, SessionModel, CaptureModel];

// Indexes are built once, on purpose, by `connectDatabase`: background builds cannot be awaited.
mongoose.set('autoIndex', false);

/**
 * Connects and makes sure every collection and index exists, so the TTL and the partial unique
 * indexes are always in place (and transactions never have to create a collection).
 */
export async function connectDatabase(
  uri: string,
  options: { dbName?: string } = {},
): Promise<void> {
  // Ten seconds instead of thirty: an unreachable cluster should fail fast at startup.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, ...options });
  for (const model of MODELS) {
    await model.createCollection();
    await model.syncIndexes();
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
