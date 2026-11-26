import type { BookPosition } from './book';
import {
  INDEX_ROWS_PER_PAGE,
  INDEX_START,
  canGoNextPlace,
  canGoPreviousPlace,
  clampPlace,
  entryPlace,
  indexPageCount,
  indexRows,
  lastIndexPlace,
  nextPlace,
  placeAfterRemoval,
  placeAnnouncement,
  placeLabel,
  previousPlace,
  shownIndexPages,
  type BookPlace,
} from './bookPlace';

const at = (entryIndex: number, side: BookPosition['side'] = 'first'): BookPlace =>
  entryPlace({ entryIndex, side });
const index = (page: number): BookPlace => ({ at: 'index', page });

describe('the pages of the index', () => {
  it('fits 7 games on a page', () => {
    expect(INDEX_ROWS_PER_PAGE).toBe(7);
  });

  it.each([
    [0, 1],
    [1, 1],
    [7, 1],
    [8, 2],
    [14, 2],
    [15, 3],
  ])('%i games take %i pages', (rows, pages) => {
    expect(indexPageCount(rows)).toBe(pages);
  });

  it('cuts the games into pages, the last one shorter', () => {
    const items = Array.from({ length: 9 }, (_, n) => n);
    expect(indexRows(items, 0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(indexRows(items, 1)).toEqual([7, 8]);
    expect(indexRows(items, 2)).toEqual([]);
  });

  it('shows one page, or the pair of a spread when the right one exists', () => {
    expect(shownIndexPages(1, 'single', 15)).toEqual([1]);
    expect(shownIndexPages(0, 'spread', 15)).toEqual([0, 1]);
    expect(shownIndexPages(2, 'spread', 15)).toEqual([2]);
    expect(shownIndexPages(1, 'spread', 15)).toEqual([0, 1]);
  });

  it('knows its last page in each layout', () => {
    expect(lastIndexPlace('single', 15)).toEqual(index(2));
    expect(lastIndexPlace('spread', 15)).toEqual(index(2));
    expect(lastIndexPlace('spread', 14)).toEqual(index(0));
    expect(lastIndexPlace('single', 0)).toEqual(INDEX_START);
  });
});

describe('clampPlace', () => {
  it('moves an odd page of the index to the pair it belongs to in a spread', () => {
    expect(clampPlace(index(1), 'spread', 15, 15)).toEqual(index(0));
    expect(clampPlace(index(1), 'single', 15, 15)).toEqual(index(1));
  });

  it('keeps the index inside its pages when there are fewer games', () => {
    expect(clampPlace(index(2), 'single', 8, 8)).toEqual(index(1));
  });

  it('keeps the entry inside the book, and goes to the index when there is none', () => {
    expect(clampPlace(at(5), 'single', 3, 3)).toEqual(at(2));
    expect(clampPlace(at(0), 'single', 0, 0)).toEqual(INDEX_START);
  });

  it('returns the same place when nothing changes', () => {
    const place = at(1, 'second');
    expect(clampPlace(place, 'single', 3, 3)).toBe(place);
  });
});

describe('turning pages with the index', () => {
  describe('in a single page', () => {
    it('goes through the index and on to the first page of the first entry', () => {
      expect(nextPlace(index(0), 'single', 9, 9)).toEqual(index(1));
      expect(nextPlace(index(1), 'single', 9, 9)).toEqual(at(0));
      expect(nextPlace(at(0), 'single', 9, 9)).toEqual(at(0, 'second'));
    });

    it('goes back from the first page of the first entry to the last page of the index', () => {
      expect(previousPlace(at(0, 'second'), 'single', 9, 9)).toEqual(at(0));
      expect(previousPlace(at(0), 'single', 9, 9)).toEqual(index(1));
      expect(previousPlace(index(1), 'single', 9, 9)).toEqual(index(0));
    });
  });

  describe('in a spread', () => {
    it('shows the index two pages at a time', () => {
      expect(nextPlace(index(0), 'spread', 15, 15)).toEqual(index(2));
      expect(nextPlace(index(2), 'spread', 15, 15)).toEqual(at(0));
      expect(previousPlace(at(0), 'spread', 15, 15)).toEqual(index(2));
      expect(previousPlace(index(2), 'spread', 15, 15)).toEqual(index(0));
    });
  });

  it('stops at the first page of the index', () => {
    expect(canGoPreviousPlace(INDEX_START)).toBe(false);
    expect(previousPlace(INDEX_START, 'single', 3, 3)).toBe(INDEX_START);
    expect(canGoPreviousPlace(at(0))).toBe(true);
  });

  it('stops at the end of the book, as before', () => {
    const last = at(2);
    expect(canGoNextPlace(last, 'spread', 3, 3)).toBe(false);
    expect(nextPlace(last, 'spread', 3, 3)).toBe(last);
  });

  it('turns from the index to the page of a new entry in an empty journal', () => {
    expect(canGoNextPlace(INDEX_START, 'single', 0, 1)).toBe(true);
    expect(nextPlace(INDEX_START, 'single', 0, 1)).toEqual(at(0));
  });

  it('has nothing after the index of an empty journal', () => {
    expect(canGoNextPlace(INDEX_START, 'single', 0, 0)).toBe(false);
    expect(nextPlace(INDEX_START, 'single', 0, 0)).toBe(INDEX_START);
  });
});

describe('placeAfterRemoval', () => {
  it('shows the previous entry', () => {
    expect(placeAfterRemoval(2, 4, 'spread')).toEqual(at(1));
  });

  it('shows the last page of the index when the first entry was removed', () => {
    expect(placeAfterRemoval(0, 8, 'single')).toEqual(index(1));
    expect(placeAfterRemoval(0, 8, 'spread')).toEqual(index(0));
  });

  it('shows the index when no entry is left', () => {
    expect(placeAfterRemoval(0, 0, 'single')).toEqual(INDEX_START);
  });
});

describe('labels', () => {
  it('reads "Índice" when the index takes one step', () => {
    expect(placeLabel(INDEX_START, 'single', 7, 7)).toBe('Índice');
    expect(placeLabel(INDEX_START, 'spread', 14, 14)).toBe('Índice');
  });

  it('counts the steps of a longer index', () => {
    expect(placeLabel(index(1), 'single', 9, 9)).toBe('Índice · 2 de 2');
    expect(placeLabel(index(2), 'spread', 15, 15)).toBe('Índice · 2 de 2');
  });

  it('reads the entries as before', () => {
    expect(placeLabel(at(1), 'spread', 3, 3)).toBe('Entrada 2 de 3');
    expect(placeLabel(at(1, 'second'), 'single', 3, 3)).toBe('Entrada 2 de 3 · Página 2 de 2');
    expect(placeLabel(at(3), 'spread', 3, 4, true)).toBe('Nueva entrada');
  });

  it('announces the index and the entries', () => {
    expect(placeAnnouncement(INDEX_START, 'single', 3, 3, '')).toBe('Índice');
    expect(placeAnnouncement(at(0), 'spread', 3, 3, 'Hades')).toBe('Entrada 1 de 3: Hades');
  });
});
