import type { z } from 'zod';
import type { bookmarkInputSchema, bookmarkLookSchema, bookmarkSchema } from './schemas/bookmark';

export const BOOKMARK_STYLES = ['ribbon', 'tab', 'washi'] as const;

export type BookmarkStyle = (typeof BOOKMARK_STYLES)[number];

export const BOOKMARK_COLORS = ['sage', 'rose', 'orange', 'blue', 'gold', 'cocoa'] as const;

export type BookmarkColor = (typeof BOOKMARK_COLORS)[number];

/** At most this many bookmarks at once. The only place to change it. */
export const BOOKMARK_LIMIT = 8;

/** What the player chooses for a bookmark. */
export type BookmarkLook = z.infer<typeof bookmarkLookSchema>;

/** What the player sends to put a bookmark on an entry. */
export type BookmarkInput = z.infer<typeof bookmarkInputSchema>;

/**
 * A bookmark on a journal entry: one per entry at most, so the entry is its key. Its place among
 * the others is not stored: bookmarks always follow the order of the book. Dates are ISO 8601.
 */
export type Bookmark = z.infer<typeof bookmarkSchema>;
