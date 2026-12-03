import {
  CATALOG_QUERY_MAX,
  CATALOG_QUERY_MIN,
  cleanCatalogQuery,
  type CatalogSearchHit,
} from '@game-journal/contracts';
import type { CollectionItem } from './library';

/** Whether what is typed is worth sending to the catalogue (the API refuses anything else). */
export function shouldSearch(text: string): boolean {
  const { length } = cleanCatalogQuery(text);
  return length >= CATALOG_QUERY_MIN && length <= CATALOG_QUERY_MAX;
}

/** From the latest release to the oldest; what has no date goes at the end. */
export function newestFirst(hits: readonly CatalogSearchHit[]): CatalogSearchHit[] {
  // `YYYY-MM-DD` sorts as text.
  return [...hits].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
}

export interface BookOptions {
  /** Games of the collection to offer: the ones that match by title, and the ones the catalogue found. */
  collection: CollectionItem[];
  /** Catalogue results the player does not have: choosing one adds it. */
  catalog: CatalogSearchHit[];
}

/** Puts together what the journal's search box offers, with no game in both lists nor twice. */
export function mergeBookOptions(
  matches: readonly CollectionItem[],
  hits: readonly CatalogSearchHit[],
  collection: readonly CollectionItem[],
): BookOptions {
  const mine = [...matches];
  const catalog: CatalogSearchHit[] = [];
  for (const hit of hits) {
    const owned = collection.find((item) => item.game.igdbId === hit.igdbId);
    if (!owned) catalog.push(hit);
    else if (!mine.includes(owned)) mine.push(owned);
  }
  return { collection: mine, catalog };
}
