import type { Bookmark } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import { slotStyle } from './BookmarkRail';

interface BookmarkTailProps {
  bookmark: Bookmark;
  /** Its place in the rail (the "Índice" tab is 0), so it lines up with its tab. */
  slot: number;
  count: number;
}

/**
 * The rest of a bookmark on the page it marks, as if the ribbon went on into the book. Decorative:
 * hidden from assistive technology and from the pointer, and drawn inside the padding of the page
 * so it never covers text or controls.
 */
export function BookmarkTail({ bookmark, slot, count }: BookmarkTailProps) {
  return (
    <span
      aria-hidden="true"
      data-bookmark-tail={bookmark.entryId}
      style={slotStyle(slot, count)}
      className={cx(
        'bookmark-tail',
        `bookmark-tail--${bookmark.style}`,
        `bookmark--${bookmark.color}`,
      )}
    />
  );
}
