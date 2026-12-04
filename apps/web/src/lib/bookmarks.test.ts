import { BOOKMARK_COLORS, BOOKMARK_LIMIT, type Bookmark } from '@game-journal/contracts';
import {
  BOOKMARK_TITLE_MAX,
  DEFAULT_BOOKMARK_STYLE,
  PHONE_RAIL_TABS,
  bookmarkLabel,
  bookmarkTabs,
  canAddBookmark,
  nextFreeColor,
  railTabs,
} from './bookmarks';
import type { JournalItem } from './library';

const item = (n: number): JournalItem => ({
  game: { id: `g${n}`, title: `Juego ${n}`, source: 'custom', platforms: [], genres: [] },
  entry: {
    id: `e${n}`,
    userId: 'u1',
    gameId: `g${n}`,
    status: 'playing',
    loggedAt: `2026-01-0${n}T00:00:00.000Z`,
    captures: [],
  },
});

const bookmark = (entryId: string, color: Bookmark['color'] = 'sage'): Bookmark => ({
  entryId,
  userId: 'u1',
  style: 'ribbon',
  color,
  createdAt: '2026-11-26T00:00:00.000Z',
});

const ITEMS = [1, 2, 3, 4, 5, 6].map(item);

describe('bookmarkTabs', () => {
  it('follows the order of the book, not the order they were put in', () => {
    const tabs = bookmarkTabs(ITEMS, [bookmark('e5'), bookmark('e3'), bookmark('e1')]);
    expect(tabs.map((tab) => tab.item.game.title)).toEqual(['Juego 1', 'Juego 3', 'Juego 5']);
    expect(tabs.map((tab) => tab.entryIndex)).toEqual([0, 2, 4]);
  });

  it('leaves out bookmarks of entries that are not in the book', () => {
    expect(bookmarkTabs(ITEMS, [bookmark('e9'), bookmark('e2')])).toEqual([
      { bookmark: bookmark('e2'), item: ITEMS[1], entryIndex: 1 },
    ]);
  });

  it('is empty without bookmarks', () => {
    expect(bookmarkTabs(ITEMS, [])).toEqual([]);
  });
});

describe('nextFreeColor', () => {
  it('starts with the first colour of the palette', () => {
    expect(nextFreeColor([])).toBe(BOOKMARK_COLORS[0]);
  });

  it('skips the colours in use', () => {
    expect(nextFreeColor([bookmark('e1', 'sage'), bookmark('e2', 'orange')])).toBe('rose');
  });

  it('goes back to the first colour when all are in use', () => {
    const all = BOOKMARK_COLORS.map((color, n) => bookmark(`e${n}`, color));
    expect(nextFreeColor(all)).toBe(BOOKMARK_COLORS[0]);
  });
});

describe('railTabs', () => {
  const many = Array.from({ length: 8 }, (_, n) => item(n + 1));
  const tabs = bookmarkTabs(
    many,
    many.map(({ entry }) => bookmark(entry.id)),
  );
  const titles = (list: ReturnType<typeof railTabs>) => list.map((tab) => tab.item.game.title);

  it('keeps every tab on a wide screen', () => {
    expect(railTabs(tabs, { phone: false, withIndexTab: true })).toHaveLength(8);
  });

  it(`keeps ${PHONE_RAIL_TABS} tabs on a phone, counting "Índice", the first ones of the book`, () => {
    expect(titles(railTabs(tabs, { phone: true, withIndexTab: true }))).toEqual([
      'Juego 1',
      'Juego 2',
      'Juego 3',
      'Juego 4',
      'Juego 5',
    ]);
    expect(railTabs(tabs, { phone: true, withIndexTab: false })).toHaveLength(PHONE_RAIL_TABS);
  });

  it('keeps fewer as they are', () => {
    expect(railTabs(tabs.slice(0, 2), { phone: true, withIndexTab: true })).toHaveLength(2);
  });
});

describe('bookmarkLabel', () => {
  it(`keeps a title of up to ${BOOKMARK_TITLE_MAX} characters whole`, () => {
    expect(bookmarkLabel('Celeste')).toBe('Celeste');
    expect(bookmarkLabel('Ori and Will')).toBe('Ori and Will');
  });

  it('cuts a longer title with an ellipsis, without a space before it', () => {
    expect(bookmarkLabel('The Legend of Zelda: Breath of the Wild')).toBe('The Legend o…');
    expect(bookmarkLabel('Hollow Knight')).toBe('Hollow Knigh…');
    expect(bookmarkLabel('Ori and the Will')).toBe('Ori and the…');
  });

  it('counts characters, not code units', () => {
    const twelve = '🎮'.repeat(BOOKMARK_TITLE_MAX);
    expect(bookmarkLabel(twelve)).toBe(twelve);
    expect(bookmarkLabel(`${twelve}🎮`)).toBe(`${twelve}…`);
  });

  it('ignores spaces around the title', () => {
    expect(bookmarkLabel('  Hades  ')).toBe('Hades');
  });
});

describe('canAddBookmark', () => {
  it(`allows up to ${BOOKMARK_LIMIT}`, () => {
    const some = (count: number) => Array.from({ length: count }, (_, n) => bookmark(`e${n}`));
    expect(canAddBookmark(some(BOOKMARK_LIMIT - 1))).toBe(true);
    expect(canAddBookmark(some(BOOKMARK_LIMIT))).toBe(false);
  });
});

it('starts new bookmarks as a ribbon', () => {
  expect(DEFAULT_BOOKMARK_STYLE).toBe('ribbon');
});
