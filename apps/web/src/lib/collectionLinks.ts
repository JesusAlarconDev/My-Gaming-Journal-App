import { COLLECTION_QUERY_KEYS } from './collectionView';

/** The address parameter of the Collection's catalogue search, apart from `q`, the own games' one. */
export const CATALOG_PARAM = 'catalog';

/** Only the Collection's own parameters (searches, filters, order), as they come; the rest is dropped. */
export function collectionParams(params: URLSearchParams): URLSearchParams {
  const kept = new URLSearchParams();
  for (const key of [...COLLECTION_QUERY_KEYS, CATALOG_PARAM]) {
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

/** The page of a catalogue game that may not be in the collection, with the same query. */
export function catalogGamePath(igdbId: number, params?: URLSearchParams): string {
  return withParams(`/collection/catalog/${igdbId}`, params);
}

/** The Collection, with its query if there is one. */
export function collectionPath(params?: URLSearchParams): string {
  return withParams('/collection', params);
}
