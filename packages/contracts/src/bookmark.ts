export const BOOKMARK_STYLES = ['ribbon', 'tab', 'washi'] as const;

export type BookmarkStyle = (typeof BOOKMARK_STYLES)[number];

export const BOOKMARK_COLORS = ['sage', 'rose', 'orange', 'blue', 'gold', 'cocoa'] as const;

export type BookmarkColor = (typeof BOOKMARK_COLORS)[number];

/** At most this many bookmarks at once. The only place to change it. */
export const BOOKMARK_LIMIT = 8;

/** What the player chooses for a bookmark. */
export interface BookmarkLook {
  style: BookmarkStyle;
  color: BookmarkColor;
}

/**
 * A bookmark on a journal entry: one per entry at most, so the entry is its key. Its place among
 * the others is not stored: bookmarks always follow the order of the book. Dates are ISO 8601.
 */
export interface Bookmark extends BookmarkLook {
  entryId: string;
  userId: string;
  createdAt: string;
}
