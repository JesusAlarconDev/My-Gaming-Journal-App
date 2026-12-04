import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { EntryCapture } from '@game-journal/contracts';
import { canStepCapture, stepCapture, type CaptureDirection } from '@/lib/book';
import { useT } from '@/lib/i18n';
import { BookIconButton } from './BookIconButton';
import { CaptureFrame } from './CaptureFrame';

interface CaptureCarouselProps {
  captures: readonly EntryCapture[];
  gameTitle: string;
  /** Index of the capture on show, from 0. Owned by the parent so it survives layout changes. */
  index: number;
  onIndexChange: (index: number) => void;
  /** The capture on show was pressed, to see it big. */
  onOpen?: (index: number) => void;
}

/**
 * One capture at a time for narrow books. Stops at the first and last capture; the buttons stay
 * focusable there (`aria-disabled`) so keyboard focus is not lost. A single capture has no
 * controls, and without captures there is nothing to draw.
 */
export function CaptureCarousel({
  captures,
  gameTitle,
  index,
  onIndexChange,
  onOpen,
}: CaptureCarouselProps) {
  const t = useT();
  const total = captures.length;
  const shown = Math.min(index, total - 1);
  const capture = captures[shown];
  if (!capture) return null;

  const frame = (
    <CaptureFrame
      key={capture.id}
      n={shown + 1}
      gameTitle={gameTitle}
      src={capture.thumbUrl}
      onOpen={onOpen && (() => onOpen(shown))}
      className="min-w-0 flex-1"
    />
  );
  const step = (direction: CaptureDirection) => {
    if (canStepCapture(shown, direction, total)) {
      onIndexChange(stepCapture(shown, direction, total));
    }
  };
  const button = (direction: CaptureDirection) => (
    <BookIconButton
      label={t(direction === 'next' ? 'book.nextCapture' : 'book.previousCapture')}
      inactive={!canStepCapture(shown, direction, total)}
      onClick={() => step(direction)}
    >
      {direction === 'next' ? (
        <ChevronRight aria-hidden="true" size={26} strokeWidth={2.5} className="shrink-0" />
      ) : (
        <ChevronLeft aria-hidden="true" size={26} strokeWidth={2.5} className="shrink-0" />
      )}
    </BookIconButton>
  );
  // As wide as a button, so a single capture is the same size as one between the arrows.
  const spacer = <span aria-hidden="true" className="w-11 shrink-0" />;

  return (
    <div role="group" aria-label={t('book.captures')} className="space-y-2">
      <div className="flex items-center gap-2">
        {total > 1 ? button('previous') : spacer}
        {frame}
        {total > 1 ? button('next') : spacer}
      </div>
      {total > 1 && (
        <p aria-live="polite" className="text-center text-sm text-cocoa-soft">
          {t('book.captureIndicator', { n: shown + 1, total })}
        </p>
      )}
    </div>
  );
}
