import { useId, type ReactNode } from 'react';
import { BookHeart, PenLine } from 'lucide-react';
import { buttonStyles } from '@/components/ui/Button';
import type { BookLayout } from '@/lib/book';
import { INDEX_ROWS_PER_PAGE, indexPageCount, indexRows, shownIndexPages } from '@/lib/bookPlace';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import type { JournalItem } from '@/lib/library';

interface IndexSpreadProps {
  /** The games of the book, in its order (oldest entry first). */
  items: JournalItem[];
  /** The page of the index on show; in a spread, the left one of the pair. */
  page: number;
  layout: BookLayout;
  /** Goes to the entry at this place of the book. */
  onOpen: (entryIndex: number) => void;
  onNewEntry: () => void;
  /** What goes at the right end of a row (the bookmark toggle). */
  renderRowEnd?: (item: JournalItem, entryIndex: number) => ReactNode;
  /** What goes under the title of the first page (the bookmark count). */
  firstPageExtra?: ReactNode;
}

interface IndexPageProps extends Omit<IndexSpreadProps, 'page' | 'layout'> {
  page: number;
  pageCount: number;
  side: 'first' | 'second';
  /** The close button of the book sits over this page: the title leaves room for it. */
  underButtons: boolean;
}

function IndexPage({
  items,
  page,
  pageCount,
  side,
  underButtons,
  onOpen,
  onNewEntry,
  renderRowEnd,
  firstPageExtra,
}: IndexPageProps) {
  const t = useT();
  const titleId = useId();
  const first = page * INDEX_ROWS_PER_PAGE;
  const rows = indexRows(items, page);

  return (
    <section
      aria-labelledby={titleId}
      // Scrollable regions must be focusable so keyboard users can reach the overflowing rows.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cx(
        'book-page h-full overflow-y-auto p-5 md:p-7',
        side === 'first' ? 'book-page--first' : 'book-page--second',
      )}
    >
      <h2
        id={titleId}
        tabIndex={-1}
        className={cx('font-display text-2xl leading-snug', underButtons && 'pr-14')}
      >
        {t('book.index.title')}
        {pageCount > 1 && (
          <span className="ml-2 font-sans text-sm text-cocoa-soft">
            · {t('book.index.page', { page: page + 1, total: pageCount })}
          </span>
        )}
      </h2>
      {page === 0 && firstPageExtra}

      {items.length === 0 ? (
        <div className="mt-8 text-center">
          <BookHeart aria-hidden="true" size={32} className="mx-auto mb-3 text-cocoa-soft" />
          <p className="text-cocoa-soft">{t('book.index.empty')}</p>
        </div>
      ) : (
        <ol aria-label={t('book.index.listLabel')} start={first + 1} className="mt-4">
          {rows.map((item, offset) => {
            const entryIndex = first + offset;
            return (
              <li
                key={item.entry.id}
                className="flex min-h-12 items-center gap-2 border-b border-cocoa/10"
              >
                <span aria-hidden="true" className="w-6 shrink-0 font-hand text-xl text-cocoa-soft">
                  {entryIndex + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onOpen(entryIndex)}
                  className="line-clamp-2 min-w-0 py-2 text-left font-display text-lg leading-snug break-words underline-offset-4 hover:underline"
                >
                  {item.game.title}
                </button>
                {/* Dotted leader, as in a printed table of contents. */}
                <span
                  aria-hidden="true"
                  className="mb-1 min-w-4 flex-1 self-end border-b-2 border-dotted border-cocoa/25"
                />
                {renderRowEnd?.(item, entryIndex)}
              </li>
            );
          })}
        </ol>
      )}

      {page === 0 && (
        <button type="button" onClick={onNewEntry} className={buttonStyles('secondary', 'mt-6')}>
          <PenLine aria-hidden="true" size={18} />
          {t('book.index.newEntry')}
        </button>
      )}
    </section>
  );
}

/**
 * The index of the book, before the first entry: the games of the journal in the book's order,
 * a way to their entries and to a new one. In a spread it shows two pages of the index at a time.
 */
export function IndexSpread({ page, layout, ...props }: IndexSpreadProps) {
  const isSpread = layout === 'spread';
  const pageCount = indexPageCount(props.items.length);
  const [left, right] = shownIndexPages(page, layout, props.items.length);

  return (
    <div className={cx('book-sheet', isSpread && 'book-sheet--spread')}>
      <IndexPage
        {...props}
        page={left ?? 0}
        pageCount={pageCount}
        side="first"
        underButtons={!isSpread}
      />
      {isSpread && (
        <>
          {right === undefined ? (
            <div aria-hidden="true" className="book-page book-page--second" />
          ) : (
            <IndexPage {...props} page={right} pageCount={pageCount} side="second" underButtons />
          )}
          <span aria-hidden="true" className="book-spine" />
        </>
      )}
    </div>
  );
}
