import type { Game } from '@game-journal/contracts';
import { CoverPlaceholder } from '@/components/ui/CoverPlaceholder';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

/** The cover of a game on a page of the book: its image, or a generated placeholder without one. */
export function GameCover({
  game,
  className,
}: {
  game: Pick<Game, 'title' | 'coverUrl'>;
  className?: string;
}) {
  const t = useT();
  return (
    <div
      className={cx(
        'aspect-3/4 w-48 max-w-full shrink-0 self-center overflow-hidden rounded-sm bg-cream shadow-paper',
        // Beside the rating, where `CoverAndRating` has room for both.
        'sm:@min-[18rem]:w-28 sm:@min-[18rem]:self-auto',
        className,
      )}
    >
      {game.coverUrl ? (
        <img
          src={game.coverUrl}
          alt={t('game.coverAlt', { title: game.title })}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <CoverPlaceholder title={game.title} />
      )}
    </div>
  );
}
