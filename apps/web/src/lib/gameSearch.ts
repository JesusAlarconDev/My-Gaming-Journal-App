import type { Locale } from '@game-journal/contracts';
import { DEFAULT_LOCALE, LOCALE_TAGS } from './i18n';
import type { CollectionItem } from './library';
import { normalizeTitle } from './text';

export interface GameSearchResults {
  /** Games whose title matches, best first. Each carries its entry when the player already has one. */
  results: CollectionItem[];
  /** True when the text could become a new game: it is not blank and no game has exactly that title. */
  canCreate: boolean;
  /** The text as it would become the title of a new game: trimmed, with single spaces. */
  createTitle: string;
}

export const DEFAULT_SEARCH_LIMIT = 8;

/**
 * Looks for games by title, ignoring case, accents and extra spaces. Titles that start with the
 * text come first, then the ones that only contain it, each group in alphabetical order.
 * A blank text returns no results.
 */
export function searchGames(
  collection: readonly CollectionItem[],
  query: string,
  limit: number = DEFAULT_SEARCH_LIMIT,
  locale: Locale = DEFAULT_LOCALE,
): GameSearchResults {
  const needle = normalizeTitle(query);
  const createTitle = query.trim().replace(/\s+/g, ' ');
  if (needle === '') return { results: [], canCreate: false, createTitle };

  const matches = collection
    .map((item) => ({ item, title: normalizeTitle(item.game.title) }))
    .filter(({ title }) => title.includes(needle))
    .sort((a, b) => {
      const rankA = a.title.startsWith(needle) ? 0 : 1;
      const rankB = b.title.startsWith(needle) ? 0 : 1;
      return rankA - rankB || a.title.localeCompare(b.title, LOCALE_TAGS[locale]);
    });

  return {
    results: matches.slice(0, Math.max(0, limit)).map(({ item }) => item),
    canCreate: !matches.some(({ title }) => title === needle),
    createTitle,
  };
}
