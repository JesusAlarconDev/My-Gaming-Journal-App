import { normalizeTitle, type Game } from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { BookmarkModel } from '../models/Bookmark.model';
import { isObjectId } from '../models/fields';
import { GameModel, toGame } from '../models/Game.model';
import { JournalEntryModel } from '../models/JournalEntry.model';
import { inTransaction } from '../models/transaction';

function notFound(id: string): ApiError {
  return new ApiError('not_found', `There is no game ${id}`);
}

/** The player's live games, in alphabetical order regardless of case and accents. */
export async function listGames(userId: string): Promise<Game[]> {
  const docs = await GameModel.find({ userId, deletedAt: null })
    .sort({ normalizedTitle: 1, _id: 1 })
    .lean();
  return docs.map(toGame);
}

export async function getGame(userId: string, id: string): Promise<Game> {
  const doc = isObjectId(id)
    ? await GameModel.findOne({ _id: id, userId, deletedAt: null }).lean()
    : null;
  if (!doc) throw notFound(id);
  return toGame(doc);
}

async function liveGameWithTitle(userId: string, normalizedTitle: string): Promise<Game | null> {
  const doc = await GameModel.findOne({ userId, normalizedTitle, deletedAt: null }).lean();
  return doc ? toGame(doc) : null;
}

/**
 * Creates a game with an already clean title. When a live game has the same title (ignoring case,
 * accents and spaces) that game comes back and nothing is created.
 */
export async function createGame(
  userId: string,
  title: string,
): Promise<{ game: Game; created: boolean }> {
  const normalizedTitle = normalizeTitle(title);
  const existing = await liveGameWithTitle(userId, normalizedTitle);
  if (existing) return { game: existing, created: false };
  try {
    const doc = await GameModel.create({ userId, title, normalizedTitle });
    return { game: toGame(doc.toObject()), created: true };
  } catch (error) {
    // Another request created it a moment ago.
    if (!isDuplicateKeyError(error)) throw error;
    const winner = await liveGameWithTitle(userId, normalizedTitle);
    if (!winner) throw error;
    return { game: winner, created: false };
  }
}

/** Removes a game together with its entry (which can come back with it) and that entry's bookmark. */
export async function removeGame(userId: string, id: string): Promise<void> {
  if (!isObjectId(id)) throw notFound(id);
  await inTransaction(async (session) => {
    const now = new Date();
    const game = await GameModel.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: now } },
      { session },
    );
    if (!game) throw notFound(id);
    const entry = await JournalEntryModel.findOneAndUpdate(
      { userId, gameId: id, deletedAt: null },
      { $set: { deletedAt: now, deletedWithGame: true } },
      { session },
    );
    if (entry) await BookmarkModel.deleteOne({ userId, entryId: entry._id }, { session });
  });
}

/** Brings back a removed game and the entry removed with it, exactly as they were. */
export async function restoreGame(userId: string, id: string): Promise<Game> {
  if (!isObjectId(id)) throw notFound(id);
  try {
    return await inTransaction(async (session) => {
      const removed = await GameModel.findOne({ _id: id, userId, deletedAt: { $ne: null } }, null, {
        session,
      }).lean();
      if (!removed) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
      const clash = await GameModel.exists({
        userId,
        normalizedTitle: removed.normalizedTitle,
        deletedAt: null,
      }).session(session);
      if (clash) throw new ApiError('duplicate_game', 'There is already a game with this title');
      const game = await GameModel.findOneAndUpdate(
        { _id: id },
        { $set: { deletedAt: null } },
        { session, returnDocument: 'after' },
      ).lean();
      await JournalEntryModel.updateOne(
        { userId, gameId: id, deletedWithGame: true, deletedAt: { $ne: null } },
        { $set: { deletedAt: null, deletedWithGame: false } },
        { session },
      );
      if (!game) throw new ApiError('not_found', `There is nothing to restore for ${id}`);
      return toGame(game);
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ApiError('duplicate_game', 'There is already a game with this title');
    }
    throw error;
  }
}
