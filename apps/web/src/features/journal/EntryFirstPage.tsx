import { useState } from 'react';
import { Link } from 'react-router-dom';
import { captureSlots } from '@/lib/book';
import { gameDetailPath } from '@/lib/collectionLinks';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import type { JournalItem } from '@/lib/library';
import { CaptureCarousel } from './CaptureCarousel';
import { CaptureFrame } from './CaptureFrame';
import { CoverAndRating } from './CoverAndRating';
import { GameCover } from './GameCover';
import { HandDrawnStars } from './HandDrawnStars';

/**
 * First page of an entry: game name, cover, captures, rating and the player's own text.
 * Captures are three frames in a row, or one at a time (`compactCaptures`) when the book is narrow.
 * The page scrolls on its own when the content does not fit, and can be focused to do so by keyboard.
 */
export function EntryFirstPage({
  item,
  compactCaptures = false,
  clearOfButtons = false,
  className,
}: {
  item: JournalItem;
  compactCaptures?: boolean;
  /**
   * The page is alone on screen, so the buttons of the corner (remove, edit, close) sit over it:
   * the name starts below them instead of beside them, which leaves a long name its full width.
   */
  clearOfButtons?: boolean;
  className?: string;
}) {
  const t = useT();
  const { game, entry } = item;
  // Kept here, not in the carousel, so the capture on show survives a resize across the threshold.
  const [captureIndex, setCaptureIndex] = useState(0);

  return (
    <section
      aria-label={t('book.firstPage', { title: game.title })}
      // Scrollable regions must be focusable so keyboard users can reach the overflowing text.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cx(
        'book-page book-page--first h-full space-y-4 overflow-y-auto p-5 md:p-7',
        className,
      )}
    >
      {/* In a spread the buttons are over the facing page; alone, they are over this one. */}
      <h2
        tabIndex={-1}
        className={cx(
          'font-display text-2xl leading-snug text-balance break-words',
          clearOfButtons ? 'mt-10' : 'pr-28',
        )}
      >
        <Link to={gameDetailPath(game.id)} className="underline-offset-4 hover:underline">
          {game.title}
        </Link>
      </h2>

      <CoverAndRating>
        <GameCover game={game} />
        <HandDrawnStars
          value={entry.rating}
          className="h-auto max-h-24 w-full min-w-0 sm:@min-[18rem]:h-24 sm:@min-[18rem]:flex-1"
        />
      </CoverAndRating>

      {compactCaptures ? (
        <CaptureCarousel
          captures={entry.captures}
          gameTitle={game.title}
          index={captureIndex}
          onIndexChange={setCaptureIndex}
        />
      ) : (
        <div
          role="group"
          aria-label={t('book.captures')}
          className="grid grid-cols-3 gap-2 sm:gap-3"
        >
          {captureSlots(entry.captures).map((capture, index) => (
            <CaptureFrame
              key={index}
              n={index + 1}
              gameTitle={game.title}
              src={capture?.thumbUrl}
            />
          ))}
        </div>
      )}

      {entry.review ? (
        <p className="break-words whitespace-pre-line">{entry.review}</p>
      ) : (
        <p className="text-cocoa-soft italic">{t('journal.noReview')}</p>
      )}
    </section>
  );
}
