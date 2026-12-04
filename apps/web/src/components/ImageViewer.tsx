import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useT } from '@/lib/i18n';

const ROUND_BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-cocoa shadow-paper transition-colors hover:bg-cocoa/10';

interface ImageViewerProps {
  /** Name of the dialog. */
  label: string;
  urls: readonly string[];
  /** The picture on show, from 0. */
  index: number;
  /** Alternative text of the picture in position `n`, from 1. */
  altFor: (n: number) => string;
  onChange: (index: number) => void;
  onClose: () => void;
}

/**
 * One screenshot, big, in a native modal `<dialog>` as in `ConfirmDialog`: the focus stays inside
 * and goes back to where it was on closing. The arrows go round from the last picture to the first
 * and back. `data-book-keys="off"` keeps its arrows from also turning the pages of the journal.
 */
export function ImageViewer({ label, urls, index, altFor, onChange, onClose }: ImageViewerProps) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const several = urls.length > 1;
  const step = (by: number) => onChange((index + by + urls.length) % urls.length);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector<HTMLElement>('[data-first-focus]')?.focus();
    return () => {
      // Closed before giving the focus back: React also runs this with the dialog still on screen
      // (Strict Mode), and then the thumbnail behind a modal dialog could not take it.
      if (typeof dialog.close === 'function') dialog.close();
      if (origin?.isConnected) origin.focus();
    };
  }, []);

  const keys = (event: KeyboardEvent) => {
    if (!several || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  };

  return (
    // The keys and the click outside only repeat what the buttons and Escape already do.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialogRef}
      aria-label={label}
      data-book-keys="off"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keys}
      // Only the backdrop is the dialog itself: everything drawn is inside the `div`.
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(96vw,80rem)] max-w-none rounded-card bg-paper p-0 text-cocoa shadow-paper-lift backdrop:bg-cocoa/80"
    >
      <div className="space-y-3 p-3 sm:p-4">
        <div className="flex justify-end">
          <button
            type="button"
            data-first-focus=""
            onClick={onClose}
            aria-label={t('gameDetail.screenshotClose')}
            className={ROUND_BUTTON}
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <img
          src={urls[index]}
          alt={altFor(index + 1)}
          className="aspect-video max-h-[70dvh] w-full object-contain"
        />
        {several && (
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={t('gameDetail.screenshotPrevious')}
              className={ROUND_BUTTON}
            >
              <ChevronLeft aria-hidden="true" size={22} />
            </button>
            <p aria-live="polite" className="min-w-16 text-center text-sm font-semibold">
              {t('gameDetail.screenshotPosition', { n: index + 1, total: urls.length })}
            </p>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={t('gameDetail.screenshotNext')}
              className={ROUND_BUTTON}
            >
              <ChevronRight aria-hidden="true" size={22} />
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
