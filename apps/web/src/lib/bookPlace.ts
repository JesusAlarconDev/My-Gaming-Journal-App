import {
  START_POSITION,
  announcementLabel,
  canGoNext,
  canGoPrevious,
  clampPosition,
  nextPosition,
  positionAfterRemoval,
  positionLabel,
  previousPosition,
  type BookLayout,
  type BookPosition,
} from './book';
import { t } from './i18n';

/**
 * Where the open book is: on a page of the index, which comes before the first entry, or on an
 * entry. The entries keep their own `BookPosition` and the functions of `book.ts`; this only adds
 * the index in front of them.
 */
export type BookPlace =
  | {
      at: 'index';
      /** 0-based page of the index. In a spread it is always the left (even) page of the two. */
      page: number;
    }
  | { at: 'entry'; position: BookPosition };

/** How many games fit on one page of the index at the book's smallest height. */
export const INDEX_ROWS_PER_PAGE = 7;

export const INDEX_START: BookPlace = { at: 'index', page: 0 };

export function entryPlace(position: BookPosition): BookPlace {
  return { at: 'entry', position };
}

/** Pages of an index with `rows` games. An empty journal still has one: the index says it is empty. */
export function indexPageCount(rows: number): number {
  return Math.max(1, Math.ceil(rows / INDEX_ROWS_PER_PAGE));
}

/** The rows printed on one page of the index. */
export function indexRows<T>(items: readonly T[], page: number): T[] {
  const start = page * INDEX_ROWS_PER_PAGE;
  return items.slice(start, start + INDEX_ROWS_PER_PAGE);
}

/** A spread shows two pages of the index at a time, starting on an even one. */
function stepSize(layout: BookLayout): number {
  return layout === 'spread' ? 2 : 1;
}

function indexPage(page: number, layout: BookLayout, rows: number): number {
  const last = indexPageCount(rows) - 1;
  const clamped = Math.min(Math.max(page, 0), last);
  return layout === 'spread' ? clamped - (clamped % 2) : clamped;
}

/** The last page (or pair of pages) of the index. */
export function lastIndexPlace(layout: BookLayout, rows: number): BookPlace {
  return { at: 'index', page: indexPage(indexPageCount(rows) - 1, layout, rows) };
}

/** The pages of the index on show: one, or the pair of a spread (the right one only if it exists). */
export function shownIndexPages(page: number, layout: BookLayout, rows: number): number[] {
  const first = indexPage(page, layout, rows);
  if (layout === 'single') return [first];
  return first + 1 < indexPageCount(rows) ? [first, first + 1] : [first];
}

/**
 * Keeps the place inside the book when the layout or the number of games or entries changes. With
 * no entries (and no new page being written) only the index is left.
 */
export function clampPlace(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
): BookPlace {
  if (place.at === 'index') {
    const page = indexPage(place.page, layout, rows);
    return page === place.page ? place : { at: 'index', page };
  }
  if (total <= 0) return INDEX_START;
  const position = clampPosition(place.position, total);
  return position.entryIndex === place.position.entryIndex && position.side === place.position.side
    ? place
    : entryPlace(position);
}

function isLastIndexStep(page: number, layout: BookLayout, rows: number): boolean {
  return page + stepSize(layout) >= indexPageCount(rows);
}

export function canGoNextPlace(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
): boolean {
  if (place.at === 'entry') return canGoNext(place.position, layout, total);
  return !isLastIndexStep(place.page, layout, rows) || total > 0;
}

/** Only the first page of the index has nothing before it: the first entry goes back to the index. */
export function canGoPreviousPlace(place: BookPlace): boolean {
  return place.at === 'entry' || place.page > 0;
}

/** One step forward: a page (or pair) of the index, then the entries. Returns `place` itself at the end. */
export function nextPlace(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
): BookPlace {
  if (!canGoNextPlace(place, layout, rows, total)) return place;
  if (place.at === 'entry') return entryPlace(nextPosition(place.position, layout, total));
  if (!isLastIndexStep(place.page, layout, rows)) {
    return { at: 'index', page: place.page + stepSize(layout) };
  }
  return entryPlace(START_POSITION);
}

/** One step back: from the first entry to the last page of the index. Returns `place` itself at the start. */
export function previousPlace(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
): BookPlace {
  if (!canGoPreviousPlace(place)) return place;
  if (place.at === 'index') return { at: 'index', page: place.page - stepSize(layout) };
  if (canGoPrevious(place.position, layout, total)) {
    return entryPlace(previousPosition(place.position, layout, total));
  }
  return lastIndexPlace(layout, rows);
}

/**
 * Where the book goes when the entry at `removedIndex` is removed and `remaining` are left: the
 * previous page. For the first entry that is the last page of the index, and so is an empty journal.
 */
export function placeAfterRemoval(
  removedIndex: number,
  remaining: number,
  layout: BookLayout,
): BookPlace {
  if (remaining <= 0 || removedIndex <= 0) return lastIndexPlace(layout, remaining);
  return entryPlace(positionAfterRemoval(removedIndex, remaining));
}

/** "Índice", or "Índice · 2 de 3" when the index takes several steps; the entries read as today. */
export function placeLabel(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
  isNew = false,
): string {
  if (place.at === 'entry') return positionLabel(place.position, layout, total, isNew);
  const steps = Math.ceil(indexPageCount(rows) / stepSize(layout));
  if (steps <= 1) return t('book.index.title');
  return t('book.index.position', {
    n: Math.floor(place.page / stepSize(layout)) + 1,
    total: steps,
  });
}

/** What screen readers hear when the book arrives at `place`. */
export function placeAnnouncement(
  place: BookPlace,
  layout: BookLayout,
  rows: number,
  total: number,
  title: string,
  isNew = false,
): string {
  if (place.at === 'index') return placeLabel(place, layout, rows, total);
  return announcementLabel(place.position, layout, total, title, isNew);
}
