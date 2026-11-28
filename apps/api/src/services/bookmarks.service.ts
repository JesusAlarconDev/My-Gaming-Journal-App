import {
  BOOKMARK_LIMIT,
  type Bookmark,
  type BookmarkInput,
  type BookmarkLook,
} from '@game-journal/contracts';
import { ApiError } from '../errors/ApiError';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { BookmarkModel, toBookmark } from '../models/Bookmark.model';
import { isObjectId } from '../models/fields';
import { JournalEntryModel } from '../models/JournalEntry.model';

function duplicateBookmark(): ApiError {
  return new ApiError('duplicate_bookmark', 'This entry already has a bookmark');
}

function noBookmark(entryId: string): ApiError {
  return new ApiError('not_found', `There is no bookmark on ${entryId}`);
}

/** The player's bookmarks, in no particular order: the book decides it. */
export async function listBookmarks(userId: string): Promise<Bookmark[]> {
  const docs = await BookmarkModel.find({ userId }).lean();
  return docs.map(toBookmark);
}

/**
 * Puts a bookmark on a live entry. The look was already checked; then, in the mock's order: the
 * entry exists, it has no bookmark yet, and there is room for one more.
 */
export async function addBookmark(userId: string, input: BookmarkInput): Promise<Bookmark> {
  const { entryId, style, color } = input;
  const entryExists =
    isObjectId(entryId) &&
    (await JournalEntryModel.exists({ _id: entryId, userId, deletedAt: null })) !== null;
  if (!entryExists) throw new ApiError('not_found', `There is no entry ${entryId}`);
  if (await BookmarkModel.exists({ userId, entryId })) throw duplicateBookmark();
  if ((await BookmarkModel.countDocuments({ userId })) >= BOOKMARK_LIMIT) {
    throw new ApiError('bookmark_limit', `There are ${BOOKMARK_LIMIT} bookmarks already`);
  }
  try {
    const doc = await BookmarkModel.create({ userId, entryId, style, color });
    return toBookmark(doc.toObject());
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateBookmark();
    throw error;
  }
}

export async function updateBookmark(
  userId: string,
  entryId: string,
  look: BookmarkLook,
): Promise<Bookmark> {
  const doc = isObjectId(entryId)
    ? await BookmarkModel.findOneAndUpdate(
        { userId, entryId },
        { $set: { style: look.style, color: look.color } },
        { returnDocument: 'after' },
      ).lean()
    : null;
  if (!doc) throw noBookmark(entryId);
  return toBookmark(doc);
}

export async function removeBookmark(userId: string, entryId: string): Promise<void> {
  const { deletedCount } = isObjectId(entryId)
    ? await BookmarkModel.deleteOne({ userId, entryId })
    : { deletedCount: 0 };
  if (deletedCount === 0) throw noBookmark(entryId);
}
