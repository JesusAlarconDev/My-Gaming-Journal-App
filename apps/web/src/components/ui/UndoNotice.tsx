import { useState } from 'react';
import { X } from 'lucide-react';
import { useDismissTimer } from '@/hooks/useDismissTimer';
import type { Notice } from '@/hooks/useUndoNotice';
import { useT } from '@/lib/i18n';

/** How long a notice stays before it goes away by itself. */
export const NOTICE_DURATION_MS = 10_000;

interface UndoNoticeProps {
  notice: Notice | null;
  onDismiss: () => void;
}

// On the dark box the page-wide focus ring (orange) would not be seen: use the paper color.
const controlStyles =
  'inline-flex min-h-11 items-center justify-center rounded-full text-paper hover:bg-paper/15 focus-visible:outline-paper aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

/**
 * The notice of a view: a message that goes away by itself, with "Deshacer" when there is something
 * to take back. The two live regions are always in the page (a region that appears together with its
 * text is not always announced): the polite one carries the messages and the assertive one the
 * failures. The assertive one has no `role="alert"`, so an empty page has no alert in it.
 * Whatever is `info` is only announced and drawn as hidden text. It waits while the pointer or the
 * keyboard focus is on it.
 */
export function UndoNotice({ notice, onDismiss }: UndoNoticeProps) {
  const timer = useDismissTimer({
    ms: NOTICE_DURATION_MS,
    onExpire: onDismiss,
    active: notice !== null,
    resetKey: notice?.id,
  });

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-36 z-40 md:inset-x-auto md:bottom-8 md:left-1/2 md:w-md md:-translate-x-1/2">
      <div aria-live="polite">
        {notice?.kind === 'undo' && (
          <NoticeBox key={notice.id} notice={notice} onDismiss={onDismiss} timer={timer} />
        )}
        {notice?.kind === 'info' && <p className="sr-only">{notice.message}</p>}
      </div>
      <div aria-live="assertive">
        {notice?.kind === 'error' && (
          <NoticeBox key={notice.id} notice={notice} onDismiss={onDismiss} timer={timer} />
        )}
      </div>
    </div>
  );
}

function NoticeBox({
  notice,
  onDismiss,
  timer,
}: {
  notice: Extract<Notice, { kind: 'undo' | 'error' }>;
  onDismiss: () => void;
  timer: ReturnType<typeof useDismissTimer>;
}) {
  const t = useT();
  const [undoing, setUndoing] = useState(false);

  const undo = async () => {
    if (notice.kind !== 'undo' || undoing) return;
    setUndoing(true);
    try {
      await notice.undo();
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div
      {...timer}
      className="pointer-events-auto flex items-center gap-2 rounded-card bg-cocoa py-2 pr-2 pl-4 text-paper shadow-paper-lift"
    >
      <p className="min-w-0 flex-1 text-sm">{notice.message}</p>
      {notice.kind === 'undo' && (
        <button
          type="button"
          aria-disabled={undoing}
          onClick={undo}
          className={`${controlStyles} border border-paper px-4 text-sm font-semibold`}
        >
          {t('undo.undo')}
        </button>
      )}
      <button
        type="button"
        aria-label={t('undo.close')}
        onClick={onDismiss}
        className={`${controlStyles} w-11 shrink-0`}
      >
        <X aria-hidden="true" size={18} strokeWidth={2.5} />
      </button>
    </div>
  );
}
