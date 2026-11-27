import type { CSSProperties } from 'react';
import { BookOpen } from 'lucide-react';
import { bookmarkLabel, type BookmarkTab } from '@/lib/bookmarks';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

interface BookmarkRailProps {
  tabs: BookmarkTab[];
  /** The entry on show, to mark its bookmark; `undefined` on the index or the page of a new entry. */
  currentEntryIndex?: number;
  /** Shows the "Índice" tab first, marked as current when `onIndex`. Not on the closed cover. */
  indexTab?: { onIndex: boolean; onGo: () => void };
  onGo: (entryIndex: number) => void;
  /** Hangs from the closed cover instead of the open book. */
  onCover?: boolean;
}

/** Each tab's place in the rail, for the CSS that lines tabs and tails up. */
export function slotStyle(slot: number, count: number): CSSProperties {
  return { '--bookmark-slot': slot, '--bookmark-count': count } as CSSProperties;
}

/**
 * The tabs that stick out of the book: the "Índice" tab and then one per bookmark, in the order of
 * the book. Each one goes to its page. On phones they stick out of the top edge; from `md`, out of
 * the right one (see `bookmarks.css`).
 */
export function BookmarkRail({
  tabs,
  currentEntryIndex,
  indexTab,
  onGo,
  onCover = false,
}: BookmarkRailProps) {
  const t = useT();
  const first = indexTab ? 1 : 0;
  const count = tabs.length + first;
  if (count === 0) return null;

  return (
    <nav
      aria-label={t('book.bookmarks.railLabel')}
      className={cx('bookmark-rail', onCover && 'bookmark-rail--cover')}
    >
      <ol className="bookmark-rail__list" style={slotStyle(0, count)}>
        {indexTab && (
          <li className="min-w-0">
            <button
              type="button"
              onClick={indexTab.onGo}
              aria-current={indexTab.onIndex ? 'page' : undefined}
              className="bookmark bookmark--index"
            >
              <BookOpen aria-hidden="true" size={14} strokeWidth={2.5} className="shrink-0" />
              <span className="bookmark__title">{t('book.bookmarks.indexTab')}</span>
            </button>
          </li>
        )}
        {tabs.map(({ bookmark, item, entryIndex }) => (
          <li key={bookmark.entryId} className="min-w-0">
            <button
              type="button"
              onClick={() => onGo(entryIndex)}
              aria-label={t('book.bookmarks.goTo', { title: item.game.title })}
              aria-current={entryIndex === currentEntryIndex ? 'page' : undefined}
              title={item.game.title}
              className={cx(
                'bookmark',
                `bookmark--${bookmark.style}`,
                `bookmark--${bookmark.color}`,
              )}
            >
              <span className="bookmark__title">{bookmarkLabel(item.game.title)}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
