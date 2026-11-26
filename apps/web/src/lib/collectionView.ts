import { GAME_STATUSES, type GameStatus } from '@game-journal/contracts';
import type { CollectionItem } from './library';
import { normalizeTitle } from './text';

/** `none` is the games that have no entry yet. */
export type StatusFilter = 'all' | 'none' | GameStatus;

export type CollectionSort = 'default' | 'title-asc' | 'title-desc' | 'rating' | 'recent';

export interface CollectionQuery {
  /** What was typed in the search box, as typed. */
  q: string;
  status: StatusFilter;
  /** One genre as the data spells it; empty means every genre. */
  genre: string;
  sort: CollectionSort;
}

/** The address parameters that belong to the Collection's search, filters and order. */
export const COLLECTION_QUERY_KEYS = ['q', 'status', 'genre', 'sort'] as const;

export const DEFAULT_QUERY: CollectionQuery = { q: '', status: 'all', genre: '', sort: 'default' };

export const STATUS_FILTERS: readonly StatusFilter[] = ['all', ...GAME_STATUSES, 'none'];
export const COLLECTION_SORTS: readonly CollectionSort[] = [
  'default',
  'title-asc',
  'title-desc',
  'rating',
  'recent',
];

// Accents and capitals do not matter and "Mundo 2" comes before "Mundo 10".
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** The genres of the collection, once each, in alphabetical order. */
export function availableGenres(collection: readonly CollectionItem[]): string[] {
  const byKey = new Map<string, string>();
  for (const { game } of collection) {
    for (const genre of game.genres) {
      const key = normalizeTitle(genre);
      if (key !== '' && !byKey.has(key)) byKey.set(key, genre);
    }
  }
  return [...byKey.values()].sort(collator.compare);
}

/** True when nothing narrows or reorders the collection (a search of only spaces counts as nothing). */
export function isDefaultQuery(query: CollectionQuery): boolean {
  return (
    query.q.trim() === '' &&
    query.status === DEFAULT_QUERY.status &&
    query.genre === DEFAULT_QUERY.genre &&
    query.sort === DEFAULT_QUERY.sort
  );
}

/** How many of the filters in the panel (status, genre, order) are set. The search is not one of them. */
export function activeFilterCount(query: CollectionQuery): number {
  return [
    query.status !== DEFAULT_QUERY.status,
    query.genre !== DEFAULT_QUERY.genre,
    query.sort !== DEFAULT_QUERY.sort,
  ].filter(Boolean).length;
}

/** Reads the query out of the address. Anything unknown, empty or repeated falls back to its default. */
export function parseCollectionQuery(
  params: URLSearchParams,
  genres: readonly string[],
): CollectionQuery {
  const status = params.get('status');
  const sort = params.get('sort');
  const genre = normalizeTitle(params.get('genre') ?? '');
  return {
    q: params.get('q') ?? DEFAULT_QUERY.q,
    status: STATUS_FILTERS.find((candidate) => candidate === status) ?? DEFAULT_QUERY.status,
    genre:
      genre === ''
        ? DEFAULT_QUERY.genre
        : (genres.find((candidate) => normalizeTitle(candidate) === genre) ?? DEFAULT_QUERY.genre),
    sort: COLLECTION_SORTS.find((candidate) => candidate === sort) ?? DEFAULT_QUERY.sort,
  };
}

/** The address for a query: what is at its default is left out. The search is kept as typed. */
export function collectionQueryToParams(query: CollectionQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q.trim() !== '') params.set('q', query.q);
  if (query.status !== DEFAULT_QUERY.status) params.set('status', query.status);
  if (query.genre !== DEFAULT_QUERY.genre) params.set('genre', query.genre);
  if (query.sort !== DEFAULT_QUERY.sort) params.set('sort', query.sort);
  return params;
}

function matches(item: CollectionItem, query: CollectionQuery): boolean {
  const needle = normalizeTitle(query.q);
  if (needle !== '' && !normalizeTitle(item.game.title).includes(needle)) return false;
  if (query.status === 'none' && item.entry) return false;
  if (query.status !== 'all' && query.status !== 'none' && item.entry?.status !== query.status) {
    return false;
  }
  if (query.genre !== '') {
    const wanted = normalizeTitle(query.genre);
    if (!item.game.genres.some((genre) => normalizeTitle(genre) === wanted)) return false;
  }
  return true;
}

const byTitle = (a: CollectionItem, b: CollectionItem) =>
  collator.compare(a.game.title, b.game.title) || a.game.id.localeCompare(b.game.id);

/** Compares two values where a missing one always goes last. */
function missingLast<T>(a: T | undefined, b: T | undefined, compare: (a: T, b: T) => number) {
  if (a === undefined || b === undefined) {
    return a === b ? 0 : a === undefined ? 1 : -1;
  }
  return compare(a, b);
}

const sorters: Record<CollectionSort, ((a: CollectionItem, b: CollectionItem) => number) | null> = {
  default: null,
  'title-asc': byTitle,
  'title-desc': (a, b) => byTitle(b, a),
  rating: (a, b) => missingLast(a.entry?.rating, b.entry?.rating, (x, y) => y - x) || byTitle(a, b),
  recent: (a, b) =>
    missingLast(a.entry?.loggedAt, b.entry?.loggedAt, (x, y) => y.localeCompare(x)) ||
    byTitle(a, b),
};

/** The games that fit the query, in the order it asks for. The collection itself is left untouched. */
export function applyCollectionQuery(
  collection: readonly CollectionItem[],
  query: CollectionQuery,
): CollectionItem[] {
  const result = collection.filter((item) => matches(item, query));
  const sorter = sorters[query.sort];
  return sorter ? result.sort(sorter) : result;
}
