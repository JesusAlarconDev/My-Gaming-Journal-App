import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { GameStatus, Rating } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import { CoverPlaceholder } from './CoverPlaceholder';
import { RatingStars } from './RatingStars';
import { StatusBadge } from './StatusBadge';

export type Tilt = -2 | -1 | 0 | 1 | 2;

const tilts: Record<Tilt, string> = {
  [-2]: 'motion-safe:-rotate-2',
  [-1]: 'motion-safe:-rotate-1',
  0: '',
  1: 'motion-safe:rotate-1',
  2: 'motion-safe:rotate-2',
};

interface PolaroidCardProps {
  title: string;
  coverUrl?: string;
  subtitle?: string;
  status?: GameStatus;
  rating?: Rating;
  tilt?: Tilt;
  titleAs?: 'h2' | 'h3' | 'h4';
  /** An optional control under the card, e.g. a link. The card only places it. */
  action?: ReactNode;
  /** An optional control over the corner of the photo, e.g. a menu button. The card only places it. */
  menu?: ReactNode;
  /**
   * Where the game's page is. The title is the link; the picture takes there too, but it is left
   * out of the keyboard and of screen readers so the card has one link to it, not two.
   */
  href?: string;
  className?: string;
}

/** Photo-style card for a game. Purely presentational: it receives plain values, never mock data. */
export function PolaroidCard({
  title,
  coverUrl,
  subtitle,
  status,
  rating,
  tilt = 0,
  titleAs: Title = 'h3',
  action,
  menu,
  href,
  className,
}: PolaroidCardProps) {
  const t = useT();
  const cover = (
    <div className="aspect-square overflow-hidden bg-cream">
      {coverUrl ? (
        <img
          src={coverUrl}
          alt={t('game.coverAlt', { title })}
          loading="lazy"
          // Catalogue covers are 3:4: the top, where the title usually is, stays in the square.
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <CoverPlaceholder title={title} />
      )}
    </div>
  );
  return (
    <article
      className={cx(
        'relative rounded-sm bg-paper p-3 pb-4 shadow-paper ring-1 ring-cocoa/5 transition-transform duration-200 motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-paper-lift',
        tilts[tilt],
        className,
      )}
    >
      {href ? (
        <Link to={href} tabIndex={-1} aria-hidden="true" className="block">
          {cover}
        </Link>
      ) : (
        cover
      )}
      {menu && <div className="absolute top-4 right-4 z-10">{menu}</div>}
      <div className="mt-3 space-y-1.5 px-1">
        <Title className="line-clamp-2 font-display text-lg leading-snug">
          {href ? (
            <Link to={href} className="underline-offset-4 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </Title>
        {subtitle && <p className="truncate text-sm text-cocoa-soft">{subtitle}</p>}
        {(status || rating !== undefined) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {status && <StatusBadge status={status} />}
            {rating !== undefined && <RatingStars value={rating} />}
          </div>
        )}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </article>
  );
}
