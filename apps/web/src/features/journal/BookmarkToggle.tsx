import { useCallback, useRef, useState } from 'react';
import { Bookmark as BookmarkIcon, BookmarkCheck } from 'lucide-react';
import { BOOKMARK_LIMIT, type Bookmark, type BookmarkLook } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import { BookmarkPopover } from './BookmarkPopover';

interface BookmarkToggleProps {
  /** The game of the row, for the names. */
  title: string;
  /** Its bookmark, if it has one. */
  bookmark?: Bookmark;
  /** No room for one more: a row without a bookmark cannot add one. */
  atLimit: boolean;
  /** The id of the text that explains the limit. */
  limitId: string;
  onAdd: () => void;
  onUpdate: (look: BookmarkLook) => void;
  onRemove: () => void;
}

/**
 * The bookmark button at the end of a row of the index. Without a bookmark it puts one and opens
 * its popover to choose the style and the colour; with one it opens or closes that popover. At the
 * limit, a row without a bookmark keeps its button focusable but inactive, and says why.
 */
export function BookmarkToggle({
  title,
  bookmark,
  atLimit,
  limitId,
  onAdd,
  onUpdate,
  onRemove,
}: BookmarkToggleProps) {
  const t = useT();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const blocked = !bookmark && atLimit;

  // A bookmark that could not be saved goes away again, and so does its popover.
  if (open && !bookmark) setOpen(false);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const press = () => {
    if (blocked) return;
    if (!bookmark) {
      onAdd();
      setOpen(true);
    } else setOpen((current) => !current);
  };

  const Icon = bookmark ? BookmarkCheck : BookmarkIcon;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('book.bookmarks.toggle', { title })}
        aria-pressed={bookmark !== undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={blocked}
        aria-describedby={blocked ? limitId : undefined}
        title={blocked ? t('book.bookmarks.limit', { max: BOOKMARK_LIMIT }) : undefined}
        onClick={press}
        className={cx(
          'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors',
          bookmark ? `bookmark--${bookmark.color} text-(--bookmark-color)` : 'text-cocoa-soft',
          blocked ? 'cursor-not-allowed opacity-50' : 'hover:bg-cocoa/10',
        )}
      >
        <Icon
          aria-hidden="true"
          size={22}
          strokeWidth={2.25}
          fill={bookmark ? 'currentColor' : 'none'}
        />
      </button>
      {open && bookmark && (
        <BookmarkPopover
          bookmark={bookmark}
          title={title}
          anchorRef={buttonRef}
          onUpdate={onUpdate}
          onRemove={() => {
            onRemove();
            close(true);
          }}
          onClose={close}
        />
      )}
    </>
  );
}
