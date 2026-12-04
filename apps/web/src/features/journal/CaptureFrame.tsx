import { useState, type ReactNode } from 'react';
import { ImageOff } from 'lucide-react';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

const TILTS = ['motion-safe:-rotate-2', 'motion-safe:rotate-1', 'motion-safe:-rotate-1'] as const;

/**
 * The polaroid around a screenshot, tilted by its position (`n`, from 1). Made of spans so it can
 * also be what a button draws.
 */
export function PolaroidFrame({
  n,
  className,
  children,
}: {
  n: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'block rounded-sm bg-paper p-1.5 pb-4 shadow-paper ring-1 ring-cocoa/5',
        TILTS[(n - 1) % TILTS.length],
        className,
      )}
    >
      <span className="block aspect-4/3 overflow-hidden bg-cream">{children}</span>
    </span>
  );
}

interface CaptureFrameProps {
  /** Position among the captures, starting at 1. */
  n: number;
  gameTitle: string;
  src: string;
  /** Pressing the picture shows it big; without it the picture is not a button. */
  onOpen?: () => void;
  className?: string;
}

/** A screenshot in its polaroid. One that cannot be loaded says so instead. */
export function CaptureFrame({ n, gameTitle, src, onOpen, className }: CaptureFrameProps) {
  const t = useT();
  // The address that failed, so another one is tried again.
  const [failed, setFailed] = useState<string>();
  const image = (
    <img
      src={src}
      alt={t('book.captureAlt', { n, title: gameTitle })}
      loading="lazy"
      onError={() => setFailed(src)}
      className="h-full w-full object-cover"
    />
  );

  return (
    <PolaroidFrame n={n} className={className}>
      {failed === src ? (
        <span className="flex h-full w-full flex-col items-center justify-center gap-1 bg-sage/30 p-1 text-center text-sage-deep">
          <ImageOff aria-hidden="true" size={20} />
          <span aria-hidden="true" className="text-xs leading-tight">
            {t('book.captureBroken')}
          </span>
          <span className="sr-only">{t('book.captureBrokenAlt', { n, title: gameTitle })}</span>
        </span>
      ) : onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('book.captureOpen', { n, title: gameTitle })}
          className="block h-full w-full cursor-zoom-in"
        >
          {image}
        </button>
      ) : (
        image
      )}
    </PolaroidFrame>
  );
}
