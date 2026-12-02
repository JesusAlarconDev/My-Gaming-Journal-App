import { useEffect, useState } from 'react';
import { cleanCatalogQuery, type CatalogSearchHit } from '@game-journal/contracts';
import { shouldSearch } from '@/lib/catalogSearch';
import { services } from '@/services';

/** How long the player has to stop typing before the catalogue is asked. */
export const CATALOG_SEARCH_DELAY_MS = 300;

export type CatalogSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; hits: CatalogSearchHit[] }
  | { status: 'error'; error: Error };

type Answer = { query: string; attempt: number } & (
  { status: 'success'; hits: CatalogSearchHit[] } | { status: 'error'; error: Error }
);

/**
 * Searches the catalogue for what is typed, once per pause, not once per key. An answer to a text
 * that is no longer there is ignored. `submit` asks right away (Enter, or trying again).
 */
export function useCatalogSearch(text: string) {
  const query = cleanCatalogQuery(text);
  const searchable = shouldSearch(text);
  /** The search the player asked for by hand: it does not wait. */
  const [asked, setAsked] = useState({ attempt: 0, query: '' });
  const [answer, setAnswer] = useState<Answer>();

  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    const { attempt } = asked;
    const timer = setTimeout(
      () => {
        services.catalog.search(query).then(
          (hits) => {
            if (!cancelled) setAnswer({ query, attempt, status: 'success', hits });
          },
          (reason: unknown) => {
            if (cancelled) return;
            const error = reason instanceof Error ? reason : new Error(String(reason));
            setAnswer({ query, attempt, status: 'error', error });
          },
        );
      },
      asked.query === query ? 0 : CATALOG_SEARCH_DELAY_MS,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searchable, asked]);

  const current = answer?.query === query && answer.attempt === asked.attempt;
  const state: CatalogSearchState = !searchable
    ? { status: 'idle' }
    : !current
      ? { status: 'loading' }
      : answer.status === 'success'
        ? { status: 'success', hits: answer.hits }
        : { status: 'error', error: answer.error };

  const submit = () => setAsked(({ attempt }) => ({ attempt: attempt + 1, query }));

  return { ...state, query, submit };
}
