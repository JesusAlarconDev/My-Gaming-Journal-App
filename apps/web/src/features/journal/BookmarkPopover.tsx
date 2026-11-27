import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Trash2 } from 'lucide-react';
import { BOOKMARK_STYLES, type Bookmark, type BookmarkLook } from '@game-journal/contracts';
import { Button } from '@/components/ui/Button';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useT } from '@/lib/i18n';
import { ColorSwatchGroup } from './ColorSwatchGroup';

interface BookmarkPopoverProps {
  bookmark: Bookmark;
  /** The game the bookmark is on, for the title. */
  title: string;
  /** The button that opened it: the popover sits next to it and gives the focus back to it. */
  anchorRef: RefObject<HTMLElement | null>;
  onUpdate: (look: BookmarkLook) => void;
  onRemove: () => void;
  /** Closes it; `returnFocus` puts the focus back on the button that opened it. */
  onClose: (returnFocus: boolean) => void;
}

/** Room left between the popover and the button, and between the popover and the window. */
const GAP = 6;
const MARGIN = 8;

/**
 * Where the popover goes: under the button, its right edge on the button's, or above it when it
 * does not fit below. Kept inside the window.
 */
function placement(anchor: DOMRect, size: { width: number; height: number }) {
  const below = anchor.bottom + GAP;
  const top =
    below + size.height > window.innerHeight - MARGIN
      ? Math.max(MARGIN, anchor.top - GAP - size.height)
      : below;
  const left = Math.min(
    Math.max(MARGIN, anchor.right - size.width),
    window.innerWidth - MARGIN - size.width,
  );
  return { top, left };
}

/**
 * The tooltip to make a bookmark one's own: style, colour and "Quitar". It is a non-modal dialog
 * that comes right after its button in the page, so Tab reaches it naturally, but it is drawn with
 * `position: fixed` next to the button so the page it sits in cannot clip it. Each choice applies
 * at once. Escape, a press outside or the button again close it. The book's arrow keys leave it
 * alone (`data-book-keys="off"`), since its radios use them.
 */
export function BookmarkPopover({
  bookmark,
  title,
  anchorRef,
  onUpdate,
  onRemove,
  onClose,
}: BookmarkPopoverProps) {
  const t = useT();
  const titleId = useId();
  const groupName = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  // Placed before it is painted, and again whenever the page scrolls or the window changes.
  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current;
      const popover = ref.current;
      if (!anchor || !popover) return;
      const { width, height } = popover.getBoundingClientRect();
      setPosition(placement(anchor.getBoundingClientRect(), { width, height }));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef]);

  // On opening, the focus goes to the chosen style.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input:checked')?.focus();
  }, []);

  // A press anywhere else closes it, without taking the focus from where the press went. The
  // button that opened it handles its own press (it toggles).
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [anchorRef, onClose]);

  // Escape closes it and gives the focus back to its button. A native listener, as the dialog is
  // not itself a control.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const look: BookmarkLook = { style: bookmark.style, color: bookmark.color };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      data-book-keys="off"
      style={position ?? undefined}
      className="fixed z-30 w-72 max-w-[calc(100vw-1rem)] space-y-4 rounded-card bg-paper p-4 text-cocoa shadow-paper-lift ring-1 ring-cocoa/10"
    >
      <p id={titleId} className="font-display text-lg leading-snug break-words">
        {t('book.bookmarks.dialogTitle', { title })}
      </p>
      <ChipGroup
        name={`${groupName}-style`}
        legend={t('book.bookmarks.style')}
        options={BOOKMARK_STYLES.map((style) => ({
          value: style,
          label: t(`book.bookmarks.styles.${style}`),
        }))}
        value={bookmark.style}
        onChange={(style) => onUpdate({ ...look, style })}
      />
      <ColorSwatchGroup
        name={`${groupName}-color`}
        value={bookmark.color}
        onChange={(color) => onUpdate({ ...look, color })}
      />
      <Button variant="secondary" onClick={onRemove} className="w-full">
        <Trash2 aria-hidden="true" size={18} />
        {t('book.bookmarks.remove')}
      </Button>
    </div>
  );
}
