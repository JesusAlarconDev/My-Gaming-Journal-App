import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATALOG_QUERY_MAX, type CatalogSearchHit } from '@game-journal/contracts';
import { Button, buttonStyles } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { PolaroidCard, type Tilt } from '@/components/ui/PolaroidCard';
import { useAddToCollection } from '@/hooks/useAddToCollection';
import { useCatalogSearch } from '@/hooks/useCatalogSearch';
import {
  CATALOG_PARAM,
  catalogGamePath,
  collectionParams,
  gameDetailPath,
} from '@/lib/collectionLinks';
import { newestFirst } from '@/lib/catalogSearch';
import { useT } from '@/lib/i18n';
import type { CollectionItem } from '@/lib/library';
import { isServiceError } from '@/services/errors';

const TILTS: Tilt[] = [1, -1, 0, 2, -2, 0];

interface CatalogSearchProps {
  /** The player's games, which say what is already in the collection. */
  collection: readonly CollectionItem[];
  /** Loads the collection again after a game is added. */
  onAdded: () => Promise<void>;
  /** The search box, so the empty collection can lead there. */
  inputRef?: Ref<HTMLInputElement>;
}

/** What the last addition said, for the search it was made in. */
interface AddNotice {
  query: string;
  text: string;
  failed: boolean;
}

/**
 * Searching the game catalogue from the Collection, apart from the search and filters of the
 * player's own games. The text lives in the address (`?catalog=`), so coming back from a game's
 * page finds the same results.
 */
export function CatalogSearch({ collection, onAdded, inputRef }: CatalogSearchProps) {
  const t = useT();
  const id = useId();
  const [params, setParams] = useSearchParams();
  const fromAddress = params.get(CATALOG_PARAM) ?? '';

  // Kept here too, as in `useCollectionView`: the box never waits for the router to show a letter.
  const [text, setText] = useState(fromAddress);
  const [seenAddressText, setSeenAddressText] = useState(fromAddress);
  if (fromAddress !== seenAddressText) {
    setSeenAddressText(fromAddress);
    setText(fromAddress);
  }

  const search = useCatalogSearch(text);
  const { add, adding } = useAddToCollection();
  const [notice, setNotice] = useState<AddNotice>();
  const [focusRequest, setFocusRequest] = useState<{ n: number; igdbId?: number }>({ n: 0 });
  const listRef = useRef<HTMLUListElement>(null);

  // The button that was pressed is gone once the game is in: the focus goes to what replaced it.
  useEffect(() => {
    if (focusRequest.n === 0) return;
    listRef.current
      ?.querySelector<HTMLElement>(
        `[data-catalog-id="${focusRequest.igdbId}"] [data-catalog-action]`,
      )
      ?.focus();
  }, [focusRequest]);

  const write = (next: string) => {
    setText(next);
    setSeenAddressText(next);
    setNotice(undefined);
    setParams(
      (previous) => {
        const merged = new URLSearchParams(previous);
        if (next.trim() === '') merged.delete(CATALOG_PARAM);
        else merged.set(CATALOG_PARAM, next);
        return merged;
      },
      { replace: true, flushSync: true },
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setNotice(undefined);
    search.submit();
  };

  const addGame = async ({ igdbId, title }: CatalogSearchHit) => {
    setNotice(undefined);
    try {
      if ((await add(igdbId)) === undefined) return;
      await onAdded();
      setNotice({ query: search.query, text: t('catalog.added', { title }), failed: false });
      setFocusRequest((current) => ({ n: current.n + 1, igdbId }));
    } catch (error) {
      const key = isServiceError(error, 'provider_unavailable')
        ? 'common.catalogError'
        : 'catalog.addError';
      setNotice({ query: search.query, text: t(key), failed: true });
    }
  };

  const shownNotice = notice?.query === search.query ? notice : undefined;
  const hits = search.status === 'success' ? newestFirst(search.hits) : [];
  const announcement =
    search.status === 'loading'
      ? t('catalog.searching')
      : search.status !== 'success'
        ? ''
        : hits.length === 0
          ? t('catalog.noResults', { query: search.query })
          : hits.length === 1
            ? t('catalog.resultsOne')
            : t('catalog.results', { count: hits.length });

  const owned = new Map(
    collection.flatMap(({ game }) => (game.igdbId ? [[game.igdbId, game.id] as const] : [])),
  );
  const back = collectionParams(params);

  return (
    <section aria-labelledby={`${id}-title`} className="mb-10 space-y-4">
      <h2 id={`${id}-title`} className="font-display text-2xl">
        {t('catalog.label')}
      </h2>
      <form role="search" aria-labelledby={`${id}-title`} onSubmit={submit} className="flex gap-3">
        <input
          ref={inputRef}
          type="search"
          aria-labelledby={`${id}-title`}
          value={text}
          maxLength={CATALOG_QUERY_MAX}
          placeholder={t('catalog.placeholder')}
          onChange={(event) => write(event.target.value)}
          className="min-h-11 w-full max-w-xl min-w-0 rounded-full border border-cocoa bg-paper px-5 text-sm text-cocoa placeholder:text-cocoa-soft"
        />
        <Button type="submit">{t('catalog.submit')}</Button>
      </form>

      {/* Always mounted, so its changes are announced. */}
      <div aria-live="polite" className="space-y-1 text-sm">
        {announcement && <p className="text-cocoa-soft">{announcement}</p>}
        {shownNotice && (
          <p className={shownNotice.failed ? 'font-semibold text-rose-deep' : 'font-semibold'}>
            {shownNotice.text}
          </p>
        )}
      </div>

      {search.status === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          {isServiceError(search.error, 'rate_limited') ? (
            <p role="alert" className="font-semibold text-rose-deep">
              {t('catalog.tooMany')}
            </p>
          ) : (
            <ErrorState error={search.error} />
          )}
          <Button variant="secondary" onClick={search.submit}>
            {t('catalog.retry')}
          </Button>
        </div>
      )}

      {hits.length > 0 && (
        <ul
          ref={listRef}
          aria-label={t('catalog.resultsLabel')}
          className="grid grid-cols-1 gap-x-5 gap-y-8 min-[30rem]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {hits.map((hit, index) => {
            const gameId = owned.get(hit.igdbId);
            const subtitle = [hit.releaseYear, hit.platforms.join(', ')]
              .filter(Boolean)
              .join(' · ');
            return (
              <li key={hit.igdbId} data-catalog-id={hit.igdbId}>
                <PolaroidCard
                  title={hit.title}
                  coverUrl={hit.coverUrl}
                  subtitle={subtitle}
                  tilt={TILTS[index % TILTS.length]}
                  href={gameId ? gameDetailPath(gameId, back) : catalogGamePath(hit.igdbId, back)}
                  action={
                    gameId ? (
                      <Link
                        data-catalog-action
                        to={gameDetailPath(gameId, back)}
                        aria-label={t('catalog.inCollectionFor', { title: hit.title })}
                        className={buttonStyles('ghost', 'w-full')}
                      >
                        {t('catalog.inCollection')}
                      </Link>
                    ) : (
                      // `aria-disabled`, not `disabled`: the button keeps the focus while it works.
                      <Button
                        variant="secondary"
                        className="w-full"
                        data-catalog-action
                        aria-disabled={adding !== undefined || undefined}
                        aria-label={t('catalog.addFor', { title: hit.title })}
                        onClick={() => void addGame(hit)}
                      >
                        {adding === hit.igdbId ? t('catalog.adding') : t('catalog.add')}
                      </Button>
                    )
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
