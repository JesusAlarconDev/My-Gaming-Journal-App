import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type {
  CatalogRef,
  GameDetails,
  GameSource,
  GameTag,
  StoreLink,
} from '@game-journal/contracts';
import { CoverPlaceholder } from '@/components/ui/CoverPlaceholder';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { formatHours, formatReleaseDate } from '@/lib/format';
import { tagLabel, type TagKind } from '@/lib/gameTags';
import { useActiveLocale, useT } from '@/lib/i18n';

interface GameSheetProps {
  title: string;
  source: GameSource;
  coverUrl?: string;
  releaseYear?: number;
  platforms: readonly string[];
  genres: readonly GameTag[];
  details: GameDetails;
  /** What can be done with the game, under its main data. */
  actions?: ReactNode;
  /** Where the page of another catalogue game is. */
  catalogHref: (igdbId: number) => string;
}

/**
 * Everything known about a game, whether it is in the collection or only in the catalogue. The five
 * basic facts are always listed ("No especificado" when unknown); the rest only when there is data.
 * It is purely presentational: what can be done comes in `actions`.
 */
export function GameSheet({
  title,
  source,
  coverUrl,
  releaseYear,
  platforms,
  genres,
  details,
  actions,
  catalogHref,
}: GameSheetProps) {
  const t = useT();
  const locale = useActiveLocale();
  // The catalogue's texts are in English; what a player's own game carries is not.
  const english = source === 'igdb' ? 'en' : undefined;
  const hasCatalogText = english && (details.summary || details.storyline);
  const tags = (kind: TagKind, values: readonly GameTag[]) =>
    values.map((tag) => tagLabel(locale, kind, tag));
  const { releaseDate, ratings, timeToBeat } = details;
  const times = [
    ['gameDetail.hastily', timeToBeat?.hastily],
    ['gameDetail.normally', timeToBeat?.normally],
    ['gameDetail.completely', timeToBeat?.completely],
  ] as const;
  const scores = [
    ['gameDetail.critics', ratings.critics],
    ['gameDetail.players', ratings.players],
  ] as const;

  return (
    <div className="space-y-10">
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-start">
        <div className="mx-auto w-full max-w-xs rounded-sm bg-paper p-3 pb-4 shadow-paper ring-1 ring-cocoa/5 md:mx-0 motion-safe:-rotate-1">
          {/* The covers are 3:4: the whole picture is shown here, unlike on the square cards. */}
          <div className="aspect-3/4 overflow-hidden bg-cream">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={t('game.coverAlt', { title })}
                className="h-full w-full object-cover"
              />
            ) : (
              <CoverPlaceholder title={title} />
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          {actions}
          <dl className="space-y-4">
            <Fact
              label={t(
                details.developers.length > 1 ? 'gameDetail.developers' : 'gameDetail.developer',
              )}
            >
              {details.developers.join(', ')}
            </Fact>
            {details.publishers.length > 0 && (
              <Fact label={t('gameDetail.publishers')}>{details.publishers.join(', ')}</Fact>
            )}
            {releaseDate ? (
              <Fact label={t('gameDetail.releaseDate')}>{formatReleaseDate(releaseDate)}</Fact>
            ) : source === 'igdb' && releaseYear === undefined ? (
              <Fact label={t('gameDetail.releaseDate')}>{t('gameDetail.toBeAnnounced')}</Fact>
            ) : (
              <Fact label={t('gameDetail.releaseYear')}>{releaseYear}</Fact>
            )}
            <Fact label={t('gameDetail.genres')}>
              <Tags values={tags('genres', genres)} />
            </Fact>
            <Fact label={t('gameDetail.platforms')}>
              <Tags values={platforms} />
            </Fact>
            {details.themes.length > 0 && (
              <Fact label={t('gameDetail.themes')}>
                <Tags values={tags('themes', details.themes)} />
              </Fact>
            )}
            {details.gameModes.length > 0 && (
              <Fact label={t('gameDetail.gameModes')}>
                <Tags values={tags('modes', details.gameModes)} />
              </Fact>
            )}
            {details.franchise && (
              <Fact label={t('gameDetail.franchise')}>{details.franchise}</Fact>
            )}
            {(ratings.critics || ratings.players) && (
              <Fact label={t('gameDetail.ratings')}>
                {scores.map(
                  ([key, value]) =>
                    value && (
                      <span key={key} className="block">
                        {t(key)}: {t('gameDetail.score', value)}
                      </span>
                    ),
                )}
              </Fact>
            )}
            {details.ageRatings.length > 0 && (
              <Fact label={t('gameDetail.ageRatings')}>
                {details.ageRatings
                  .map(({ organization, rating }) => `${organization} ${rating}`)
                  .join(' · ')}
              </Fact>
            )}
            {timeToBeat && (
              <Fact label={t('gameDetail.timeToBeat')}>
                {times.map(
                  ([key, seconds]) =>
                    seconds !== undefined && (
                      <span key={key} className="block">
                        {t(key)}: {formatHours(seconds)}
                      </span>
                    ),
                )}
              </Fact>
            )}
          </dl>
        </div>
      </div>

      <dl className="max-w-3xl space-y-4">
        <Fact label={t('gameDetail.description')}>
          {details.summary && <p lang={english}>{details.summary}</p>}
        </Fact>
        {details.storyline && (
          <Fact label={t('gameDetail.storyline')}>
            <p lang={english}>{details.storyline}</p>
          </Fact>
        )}
      </dl>
      {hasCatalogText && locale !== 'en' && (
        <p className="-mt-6 text-sm text-cocoa-soft">{t('gameDetail.catalogEnglish')}</p>
      )}

      {details.screenshots.length > 0 && (
        <Section title={t('gameDetail.screenshots')}>
          <ul className="grid gap-4 min-[30rem]:grid-cols-2 lg:grid-cols-3">
            {details.screenshots.map((url, index) => (
              <li key={url} className="rounded-sm bg-paper p-2 shadow-paper ring-1 ring-cocoa/5">
                <img
                  src={url}
                  alt={t('gameDetail.screenshotAlt', { n: index + 1, title })}
                  loading="lazy"
                  className="aspect-video w-full object-cover"
                />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {details.videos.length > 0 && (
        <Section title={t('gameDetail.videos')}>
          <ul className="space-y-1">
            {details.videos.map(({ name, youtubeId }) => (
              <li key={youtubeId}>
                <ExternalLink
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`}
                  className="min-h-11"
                >
                  <span lang={english}>{name}</span>
                </ExternalLink>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {details.stores.length > 0 && (
        <Section title={t('gameDetail.stores')}>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {details.stores.map((link) => (
              <li key={link.url}>
                <ExternalLink href={link.url} className="min-h-11 font-semibold">
                  <StoreName {...link} />
                </ExternalLink>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <References title={t('gameDetail.dlcs')} games={details.dlcs} href={catalogHref} />
      <References
        title={t('gameDetail.expansions')}
        games={details.expansions}
        href={catalogHref}
      />
      <References title={t('gameDetail.similar')} games={details.similarGames} href={catalogHref} />
    </div>
  );
}

/** The store as text, never its logo; one without a name here is shown by its domain. */
function StoreName({ store, url }: StoreLink) {
  const t = useT();
  if (store !== 'other') return t(`stores.${store}`);
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 font-display text-2xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

interface ReferencesProps {
  title: string;
  games: readonly CatalogRef[];
  href: (igdbId: number) => string;
}

/** Other games: the ones that could be added lead to their page, the rest are just named. */
function References({ title, games, href }: ReferencesProps) {
  if (games.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="flex flex-wrap gap-3">
        {games.map((game) => (
          <li
            key={game.igdbId}
            className="flex min-h-11 items-center gap-2 rounded-card bg-paper px-3 py-2 text-sm ring-1 ring-cocoa/15"
          >
            {game.coverUrl && (
              <img src={game.coverUrl} alt="" loading="lazy" className="h-12 w-9 object-cover" />
            )}
            {game.hasPage ? (
              <Link to={href(game.igdbId)} className="font-semibold underline underline-offset-4">
                {game.title}
              </Link>
            ) : (
              <span>{game.title}</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** One piece of information; what is missing says so, as the label is never left out. */
function Fact({ label, children }: { label: string; children?: ReactNode }) {
  const t = useT();
  const missing = !children && children !== 0;
  return (
    <div>
      <dt className="text-sm font-semibold text-cocoa-soft">{label}</dt>
      <dd className="mt-1 break-words">
        {missing ? (
          <span className="text-cocoa-soft">{t('gameDetail.unspecified')}</span>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

function Tags({ values }: { values: readonly string[] }) {
  const t = useT();
  if (values.length === 0)
    return <span className="text-cocoa-soft">{t('gameDetail.unspecified')}</span>;
  return (
    <ul className="flex flex-wrap gap-2">
      {values.map((value) => (
        <li key={value} className="rounded-full bg-paper px-3 py-1 text-sm ring-1 ring-cocoa/15">
          {value}
        </li>
      ))}
    </ul>
  );
}
