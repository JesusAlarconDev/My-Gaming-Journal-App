import {
  GAME_STATUSES,
  normalizeTitle,
  type GameStatus,
  type Locale,
} from '@game-journal/contracts';
import { tagLabel } from './gameTags';
import { DEFAULT_LOCALE, LOCALE_TAGS } from './i18n';
import type { CollectionItem } from './library';

/** `none` is the games that have no entry yet. */
export type StatusFilter = 'all' | 'none' | GameStatus;

export type CollectionSort = 'default' | 'title-asc' | 'title-desc' | 'rating' | 'recent';

export interface CollectionQuery {
  /** What was typed in the search box, as typed. */
  q: string;
  status: StatusFilter;
  /** A genre: the catalogue's `slug`, or the name as the data spells it; empty means every genre. */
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

const collators = new Map<Locale, Intl.Collator>();

/** Accents and capitals do not matter and "Mundo 2" comes before "Mundo 10". */
function collatorFor(locale: Locale): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(LOCALE_TAGS[locale], { sensitivity: 'base', numeric: true });
    collators.set(locale, collator);
  }
  return collator;
}

export interface GenreOption {
  /** What the address and the query hold. */
  value: string;
  /** What the player reads, in their language. */
  label: string;
}

/**
 * The genres of the collection, once each by what the player reads (a typed "Plataformas" and the
 * catalogue's platform genre are one in Spanish), in alphabetical order.
 */
export function availableGenres(
  collection: readonly CollectionItem[],
  locale: Locale = DEFAULT_LOCALE,
): GenreOption[] {
  const byKey = new Map<string, GenreOption>();
  for (const { game } of collection) {
    for (const genre of game.genres) {
      const label = tagLabel(locale, 'genres', genre);
      const key = normalizeTitle(label);
      // The catalogue's slug is preferred: it means the same in every language.
      if (key !== '' && (genre.slug || !byKey.has(key))) {
        byKey.set(key, { value: genre.slug ?? genre.name, label });
      }
    }
  }
  const compare = collatorFor(locale).compare;
  return [...byKey.values()].sort((a, b) => compare(a.label, b.label));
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
  genres: readonly GenreOption[],
): CollectionQuery {
  const status = params.get('status');
  const sort = params.get('sort');
  const genre = normalizeTitle(params.get('genre') ?? '');
  return {
    q: params.get('q') ?? DEFAULT_QUERY.q,
    status: STATUS_FILTERS.find((candidate) => candidate === status) ?? DEFAULT_QUERY.status,
    genre:
      genres.find(
        ({ value, label }) => normalizeTitle(value) === genre || normalizeTitle(label) === genre,
      )?.value ?? DEFAULT_QUERY.genre,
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

/** Whether a game has the genre of the query, by its slug or by what the player reads. */
function hasGenre(item: CollectionItem, genre: string, locale: Locale): boolean {
  const wanted = normalizeTitle(genre);
  const label = normalizeTitle(tagLabel(locale, 'genres', { slug: genre, name: genre }));
  return item.game.genres.some(
    (tag) =>
      tag.slug === genre ||
      [wanted, label].includes(normalizeTitle(tagLabel(locale, 'genres', tag))),
  );
}

function matches(item: CollectionItem, query: CollectionQuery, locale: Locale): boolean {
  const needle = normalizeTitle(query.q);
  if (needle !== '' && !normalizeTitle(item.game.title).includes(needle)) return false;
  if (query.status === 'none' && item.entry) return false;
  if (query.status !== 'all' && query.status !== 'none' && item.entry?.status !== query.status) {
    return false;
  }
  return query.genre === '' || hasGenre(item, query.genre, locale);
}

type Compare = (a: CollectionItem, b: CollectionItem) => number;

const byTitle =
  (collator: Intl.Collator): Compare =>
  (a, b) =>
    collator.compare(a.game.title, b.game.title) || a.game.id.localeCompare(b.game.id);

/** Compares two values where a missing one always goes last. */
function missingLast<T>(a: T | undefined, b: T | undefined, compare: (a: T, b: T) => number) {
  if (a === undefined || b === undefined) {
    return a === b ? 0 : a === undefined ? 1 : -1;
  }
  return compare(a, b);
}

function sorterFor(sort: CollectionSort, locale: Locale): Compare | null {
  const title = byTitle(collatorFor(locale));
  switch (sort) {
    case 'default':
      return null;
    case 'title-asc':
      return title;
    case 'title-desc':
      return (a, b) => title(b, a);
    case 'rating':
      return (a, b) =>
        missingLast(a.entry?.rating, b.entry?.rating, (x, y) => y - x) || title(a, b);
    case 'recent':
      return (a, b) =>
        missingLast(a.entry?.loggedAt, b.entry?.loggedAt, (x, y) => y.localeCompare(x)) ||
        title(a, b);
  }
}

/** The games that fit the query, in the order it asks for. The collection itself is left untouched. */
export function applyCollectionQuery(
  collection: readonly CollectionItem[],
  query: CollectionQuery,
  locale: Locale = DEFAULT_LOCALE,
): CollectionItem[] {
  const result = collection.filter((item) => matches(item, query, locale));
  const sorter = sorterFor(query.sort, locale);
  return sorter ? result.sort(sorter) : result;
}
