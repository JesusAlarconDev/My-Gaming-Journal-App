import { COLLECTION_QUERY_KEYS } from './collectionView';

/** Only the Collection's own parameters (search, filters, order), as they come; the rest is dropped. */
export function collectionParams(params: URLSearchParams): URLSearchParams {
  const kept = new URLSearchParams();
  for (const key of COLLECTION_QUERY_KEYS) {
    const value = params.get(key);
    if (value !== null) kept.set(key, value);
  }
  return kept;
}

function withParams(path: string, params?: URLSearchParams): string {
  const search = params?.toString() ?? '';
  return search === '' ? path : `${path}?${search}`;
}

/** The page of a game, carrying the Collection's query so "Volver" finds it as it was. */
export function gameDetailPath(gameId: string, params?: URLSearchParams): string {
  return withParams(`/collection/${encodeURIComponent(gameId)}`, params);
}

/** The Collection, with its query if there is one. */
export function collectionPath(params?: URLSearchParams): string {
  return withParams('/collection', params);
}
