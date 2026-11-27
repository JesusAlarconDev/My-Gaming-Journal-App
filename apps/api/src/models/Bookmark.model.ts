import {
  BOOKMARK_COLORS,
  BOOKMARK_STYLES,
  type Bookmark,
  type BookmarkColor,
  type BookmarkStyle,
} from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';

export interface BookmarkDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** The entry it marks; at most one bookmark per entry. */
  entryId: Types.ObjectId;
  style: BookmarkStyle;
  color: BookmarkColor;
  createdAt: Date;
}

const bookmarkSchema = new Schema<BookmarkDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    entryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', required: true },
    style: { type: String, enum: BOOKMARK_STYLES, required: true },
    color: { type: String, enum: BOOKMARK_COLORS, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

bookmarkSchema.index({ userId: 1, entryId: 1 }, { name: 'bookmarks_entry_unique', unique: true });

export const BookmarkModel = model<BookmarkDoc>('Bookmark', bookmarkSchema);

export function toBookmark(doc: BookmarkDoc): Bookmark {
  return {
    entryId: doc.entryId.toString(),
    userId: doc.userId.toString(),
    style: doc.style,
    color: doc.color,
    createdAt: doc.createdAt.toISOString(),
  };
}
