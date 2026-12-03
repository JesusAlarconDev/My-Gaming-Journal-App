import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useT } from '@/lib/i18n';

/** IGDB's picture in its largest size; any other address is left as it is. */
const enlarged = (url: string) => url.replace('/t_screenshot_big/', '/t_1080p/');

const ROUND_BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-cocoa shadow-paper transition-colors hover:bg-cocoa/10';

/** The screenshots of a game: pressing one shows it bigger, to go through them one by one. */
export function ScreenshotGallery({ title, urls }: { title: string; urls: readonly string[] }) {
  const t = useT();
  const [shown, setShown] = useState<number>();

  return (
    <>
      <ul className="grid gap-4 min-[30rem]:grid-cols-2 lg:grid-cols-3">
        {urls.map((url, index) => (
          <li key={url} className="rounded-sm bg-paper p-2 shadow-paper ring-1 ring-cocoa/5">
            <button
              type="button"
              onClick={() => setShown(index)}
              aria-label={t('gameDetail.screenshotOpen', { n: index + 1, title })}
              className="block w-full cursor-zoom-in"
            >
              <img
                src={url}
                alt={t('gameDetail.screenshotAlt', { n: index + 1, title })}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      {shown !== undefined && urls[shown] && (
        <Viewer
          title={title}
          urls={urls}
          index={shown}
          onChange={setShown}
          onClose={() => setShown(undefined)}
        />
      )}
    </>
  );
}

interface ViewerProps {
  title: string;
  urls: readonly string[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}

/**
 * A native modal `<dialog>`, as in `ConfirmDialog`: the focus stays inside and goes back to the
 * thumbnail on closing. The arrows go round from the last picture to the first and back.
 */
function Viewer({ title, urls, index, onChange, onClose }: ViewerProps) {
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
      aria-label={t('gameDetail.screenshotViewer', { title })}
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
          src={enlarged(urls[index]!)}
          alt={t('gameDetail.screenshotAlt', { n: index + 1, title })}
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
