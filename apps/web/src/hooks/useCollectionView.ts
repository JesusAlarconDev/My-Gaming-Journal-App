import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  COLLECTION_QUERY_KEYS,
  DEFAULT_QUERY,
  activeFilterCount,
  applyCollectionQuery,
  availableGenres,
  collectionQueryToParams,
  isDefaultQuery,
  parseCollectionQuery,
  type CollectionQuery,
} from '@/lib/collectionView';
import { useActiveLocale } from '@/lib/i18n';
import type { CollectionItem } from '@/lib/library';

/**
 * The Collection as the player sees it: the search, the filters and the order live in the address
 * (`?q=…&status=…&genre=…&sort=…`), so reloading or coming back with "atrás" keeps them, and the
 * games that fit are worked out from the collection that was loaded.
 *
 * The text of the search is also kept here, so the box never depends on the router finishing a
 * transition to show what is typed; the address follows it, and a change of the address that does not
 * come from typing (e.g. "atrás") is copied back into the box.
 */
export function useCollectionView(collection: readonly CollectionItem[]) {
  const [params, setParams] = useSearchParams();
  const locale = useActiveLocale();
  const genres = useMemo(() => availableGenres(collection, locale), [collection, locale]);
  const fromAddress = useMemo(() => parseCollectionQuery(params, genres), [params, genres]);

  const [text, setText] = useState(fromAddress.q);
  const [seenAddressText, setSeenAddressText] = useState(fromAddress.q);
  // Adjusting state while rendering, which React allows for the component's own state.
  if (fromAddress.q !== seenAddressText) {
    setSeenAddressText(fromAddress.q);
    setText(fromAddress.q);
  }

  const query = useMemo<CollectionQuery>(() => ({ ...fromAddress, q: text }), [fromAddress, text]);

  const write = (next: CollectionQuery) => {
    setText(next.q);
    setSeenAddressText(next.q);
    setParams(
      (previous) => {
        // Whatever else the address carries stays; only this view's parameters are replaced.
        const merged = new URLSearchParams(previous);
        for (const key of COLLECTION_QUERY_KEYS) merged.delete(key);
        collectionQueryToParams(next).forEach((value, key) => merged.set(key, value));
        return merged;
      },
      // "Atrás" leaves the Collection instead of going letter by letter, and the address changes in
      // the same render as the box, so a quick typist never sees an older text come back.
      { replace: true, flushSync: true },
    );
  };

  const results = useMemo(
    () => applyCollectionQuery(collection, query, locale),
    [collection, query, locale],
  );

  return {
    query,
    genres,
    results,
    total: collection.length,
    activeFilters: activeFilterCount(query),
    isDefault: isDefaultQuery(query),
    setSearch: (q: string) => write({ ...query, q }),
    setStatus: (status: CollectionQuery['status']) => write({ ...query, status }),
    setGenre: (genre: string) => write({ ...query, genre }),
    setSort: (sort: CollectionQuery['sort']) => write({ ...query, sort }),
    clear: () => write(DEFAULT_QUERY),
  };
}
