import {
  BOOKMARK_COLORS,
  BOOKMARK_LIMIT,
  type Bookmark,
  type BookmarkColor,
  type BookmarkStyle,
} from '@game-journal/contracts';
import type { JournalItem } from './library';

/** A bookmark with the entry it marks and where that entry is in the book. */
export interface BookmarkTab {
  bookmark: Bookmark;
  item: JournalItem;
  entryIndex: number;
}

/** A new bookmark starts as a ribbon; the player changes it afterwards. */
export const DEFAULT_BOOKMARK_STYLE: BookmarkStyle = 'ribbon';

/**
 * The bookmarks in the order of the book (`items`, oldest entry first), whatever the order they
 * were put in. Bookmarks of entries that are not in the book are left out.
 */
export function bookmarkTabs(
  items: readonly JournalItem[],
  bookmarks: readonly Bookmark[],
): BookmarkTab[] {
  const byEntry = new Map(bookmarks.map((bookmark) => [bookmark.entryId, bookmark]));
  return items.flatMap((item, entryIndex) => {
    const bookmark = byEntry.get(item.entry.id);
    return bookmark ? [{ bookmark, item, entryIndex }] : [];
  });
}

/** The first colour of the palette that no bookmark uses, or the first one when all are taken. */
export function nextFreeColor(bookmarks: readonly Bookmark[]): BookmarkColor {
  const used = new Set(bookmarks.map((bookmark) => bookmark.color));
  return BOOKMARK_COLORS.find((color) => !used.has(color)) ?? BOOKMARK_COLORS[0];
}

/** The most characters of a title a bookmark tab shows; a longer one is cut with "…". */
export const BOOKMARK_TITLE_MAX = 12;

/**
 * The title printed on a bookmark tab: whole if it fits in `BOOKMARK_TITLE_MAX` characters, or cut
 * there (without a trailing space) followed by "…". Counts characters, not UTF-16 units.
 */
export function bookmarkLabel(title: string): string {
  const characters = Array.from(title.trim());
  if (characters.length <= BOOKMARK_TITLE_MAX) return characters.join('');
  return `${characters.slice(0, BOOKMARK_TITLE_MAX).join('').trimEnd()}…`;
}

/** On phones the rail shows at most this many tabs, counting "Índice". From `md`, all of them. */
export const PHONE_RAIL_TABS = 6;

/**
 * The bookmark tabs that fit in the rail: all of them on a wide screen; on a phone, the first ones
 * in the book's order, so that with the "Índice" tab (`withIndexTab`) there are `PHONE_RAIL_TABS`
 * tabs at most. The others are still bookmarks, reached from the index.
 */
export function railTabs(
  tabs: readonly BookmarkTab[],
  { phone, withIndexTab }: { phone: boolean; withIndexTab: boolean },
): BookmarkTab[] {
  if (!phone) return [...tabs];
  return tabs.slice(0, Math.max(0, PHONE_RAIL_TABS - (withIndexTab ? 1 : 0)));
}

export function canAddBookmark(bookmarks: readonly Bookmark[]): boolean {
  return bookmarks.length < BOOKMARK_LIMIT;
}
