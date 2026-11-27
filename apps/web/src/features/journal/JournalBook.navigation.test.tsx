import { fireEvent, screen } from '@testing-library/react';
import { openToFirstEntry } from '@/test/book';
import { render } from '@/test/render';
import { buildLibrary, chronological } from '@/lib/library';
import { services } from '@/services';
import { JournalBook } from './JournalBook';
import { COMPLETE_ENTRY, makeItem } from './testItems';

// From the oldest entry to the newest, as the journal page hands them over: the book opens on Hades.
const items = [
  makeItem({ ...COMPLETE_ENTRY, id: 'e1' }, { id: 'g1', title: 'Hades' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e2' }, { id: 'g2', title: 'Celeste' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e3' }, { id: 'g3', title: 'Hollow Knight' }),
];

const cover = () => screen.getByRole('button', { name: /Abrir el diario/ });
const openBook = () => openToFirstEntry();
const closeBook = () => fireEvent.click(screen.getByRole('button', { name: 'Cerrar el diario' }));
const nextEntry = () => screen.getByRole('button', { name: 'Entrada siguiente' });
const previousEntry = () => screen.getByRole('button', { name: 'Entrada anterior' });
const nextPage = () => screen.getByRole('button', { name: 'Página siguiente' });
const previousPage = () => screen.getByRole('button', { name: 'Página anterior' });
const liveRegion = () => document.querySelector('[aria-live="polite"]')!;
const entryTitle = () => screen.getByRole('heading', { level: 2 }).textContent;
/** Only opens the cover: the book arrives on its index. */
const openCover = () => fireEvent.click(cover());

async function mockItems() {
  const [games, entries] = await Promise.all([
    services.games.listGames(),
    services.journal.listEntries(),
  ]);
  return chronological(buildLibrary(games, entries).journal);
}

describe('JournalBook navigation', () => {
  it('walks through every mock entry from the oldest to the newest', async () => {
    render(<JournalBook items={await mockItems()} layout="spread" />);
    openBook();
    const titles = [entryTitle()];
    while (nextEntry().getAttribute('aria-disabled') === 'false') {
      fireEvent.click(nextEntry());
      titles.push(entryTitle());
    }
    expect(titles).toEqual([
      'Disco Elysium',
      'Hollow Knight',
      'Celeste',
      'Hades',
      'The Legend of Zelda: Breath of the Wild',
      'Stardew Valley',
    ]);
    expect(screen.getByText('Entrada 6 de 6')).toBeInTheDocument();
  });

  it('goes back again to the oldest entry and then stops', async () => {
    render(<JournalBook items={await mockItems()} layout="spread" />);
    openBook();
    expect(screen.getByText('Entrada 1 de 6')).toBeInTheDocument();
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    expect(screen.getByText('Entrada 3 de 6')).toBeInTheDocument();
    fireEvent.click(previousEntry());
    fireEvent.click(previousEntry());
    expect(entryTitle()).toBe('Disco Elysium');
    expect(screen.getByText('Entrada 1 de 6')).toBeInTheDocument();
    fireEvent.click(previousEntry());
    expect(entryTitle()).toBe('Índice');
    expect(previousEntry()).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens on the index with previous disabled, and disables next at the newest entry', () => {
    render(<JournalBook items={items} layout="spread" />);
    openCover();
    expect(entryTitle()).toBe('Índice');
    expect(screen.getByText('Índice', { selector: 'p' })).toBeInTheDocument();
    expect(previousEntry()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(nextEntry());
    expect(entryTitle()).toBe('Hades');
    expect(previousEntry()).toHaveAttribute('aria-disabled', 'false');
    expect(nextEntry()).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    expect(nextEntry()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(nextEntry());
    expect(screen.getByText('Entrada 3 de 3')).toBeInTheDocument();
  });

  it('never reaches a page after the newest entry by pressing next', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    expect(screen.getByText('Entrada 3 de 3')).toBeInTheDocument();
    expect(entryTitle()).toBe('Hollow Knight');
  });

  it('with one entry, only the index is before it in a spread', () => {
    render(<JournalBook items={[items[0]!]} layout="spread" />);
    openBook();
    expect(previousEntry()).toHaveAttribute('aria-disabled', 'false');
    expect(nextEntry()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Entrada 1 de 1')).toBeInTheDocument();
  });

  it('in single, turns page by page: first, second, then on to the next entry', () => {
    render(<JournalBook items={items} layout="single" />);
    openBook();
    expect(screen.getByRole('region', { name: 'Primera página de Hades' })).toBeInTheDocument();
    expect(previousPage()).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(nextPage());
    expect(screen.getByRole('region', { name: 'Segunda página de Hades' })).toBeInTheDocument();
    expect(screen.getByText('Entrada 1 de 3 · Página 2 de 2')).toBeInTheDocument();

    fireEvent.click(nextPage());
    expect(screen.getByRole('region', { name: 'Primera página de Celeste' })).toBeInTheDocument();
    fireEvent.click(previousPage());
    expect(screen.getByRole('region', { name: 'Segunda página de Hades' })).toBeInTheDocument();
    fireEvent.click(previousPage());
    expect(screen.getByRole('region', { name: 'Primera página de Hades' })).toBeInTheDocument();
    fireEvent.click(previousPage());
    expect(entryTitle()).toBe('Índice');
  });

  it('starts again on the index after closing and reopening', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    expect(entryTitle()).toBe('Hollow Knight');
    closeBook();
    openCover();
    expect(entryTitle()).toBe('Índice');
  });

  it('keeps focus on the pressed button when turning, even at the end', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    nextEntry().focus();
    fireEvent.click(nextEntry());
    fireEvent.click(nextEntry());
    expect(nextEntry()).toHaveFocus();
    fireEvent.click(nextEntry());
    expect(nextEntry()).toHaveFocus();
  });
});

describe('JournalBook announcements', () => {
  it('has an empty polite live region when the book opens', () => {
    render(<JournalBook items={items} layout="spread" />);
    openCover();
    expect(liveRegion()).toBeEmptyDOMElement();
  });

  it('announces the index when it turns back to it', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    expect(liveRegion()).toHaveTextContent('Entrada 1 de 3: Hades');
    fireEvent.click(previousEntry());
    expect(liveRegion()).toHaveTextContent('Índice');
  });

  it('announces the entry on each change', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    fireEvent.click(nextEntry());
    expect(liveRegion()).toHaveTextContent('Entrada 2 de 3: Celeste');
    fireEvent.click(nextEntry());
    expect(liveRegion()).toHaveTextContent('Entrada 3 de 3: Hollow Knight');
    fireEvent.click(previousEntry());
    expect(liveRegion()).toHaveTextContent('Entrada 2 de 3: Celeste');
  });

  it('announces the page too in single', () => {
    render(<JournalBook items={items} layout="single" />);
    openBook();
    fireEvent.click(nextPage());
    expect(liveRegion()).toHaveTextContent('Entrada 1 de 3, página 2 de 2: Hades');
  });

  it('does not announce when a press does nothing at the end of the book', () => {
    render(<JournalBook items={[items[0]!]} layout="spread" />);
    openBook();
    const before = liveRegion().textContent;
    fireEvent.click(nextEntry());
    expect(liveRegion().textContent).toBe(before);
  });

  it('does not announce when previous is pressed on the index', () => {
    render(<JournalBook items={items} layout="spread" />);
    openCover();
    fireEvent.click(previousEntry());
    expect(liveRegion()).toBeEmptyDOMElement();
  });

  it('clears the announcement when the book is reopened', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    fireEvent.click(nextEntry());
    closeBook();
    openCover();
    expect(liveRegion()).toBeEmptyDOMElement();
  });

  it('adds no status role, which the loading state of the page relies on', () => {
    render(<JournalBook items={items} layout="spread" />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    openBook();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('JournalBook keyboard', () => {
  const press = (key: string, init: KeyboardEventInit = {}) =>
    fireEvent.keyDown(screen.getByRole('group', { name: /Entrada \d de 3/ }), { key, ...init });

  it('turns forward to newer entries with the right arrow and back with the left arrow', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    press('ArrowRight');
    expect(entryTitle()).toBe('Celeste');
    press('ArrowRight');
    expect(entryTitle()).toBe('Hollow Knight');
    press('ArrowLeft');
    expect(entryTitle()).toBe('Celeste');
  });

  it('stops at the ends with the arrow keys too', () => {
    render(<JournalBook items={items} layout="spread" />);
    openCover();
    const pressOnBook = (key: string) =>
      fireEvent.keyDown(screen.getByRole('group', { name: /Índice|Entrada \d de 3/ }), { key });
    pressOnBook('ArrowLeft');
    expect(entryTitle()).toBe('Índice');
    pressOnBook('ArrowRight');
    expect(entryTitle()).toBe('Hades');
    pressOnBook('ArrowLeft');
    expect(entryTitle()).toBe('Índice');
    pressOnBook('ArrowRight');
    press('ArrowRight');
    press('ArrowRight');
    expect(entryTitle()).toBe('Hollow Knight');
  });

  it('leaves browser shortcuts alone: Alt, Ctrl, Meta and Shift with an arrow do nothing', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
      press('ArrowRight', { [modifier]: true });
    }
    expect(entryTitle()).toBe('Hades');
  });

  it('ignores other keys', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    press('ArrowDown');
    press('a');
    expect(entryTitle()).toBe('Hades');
  });

  it('works from the navigation buttons too', () => {
    render(<JournalBook items={items} layout="spread" />);
    openBook();
    fireEvent.keyDown(nextEntry(), { key: 'ArrowRight' });
    expect(entryTitle()).toBe('Celeste');
  });

  it('turns pages with the arrow keys in single', () => {
    render(<JournalBook items={items} layout="single" />);
    openBook();
    press('ArrowRight');
    expect(screen.getByRole('region', { name: 'Segunda página de Hades' })).toBeInTheDocument();
  });

  it('does nothing while the book is closed', () => {
    render(<JournalBook items={items} layout="spread" />);
    fireEvent.keyDown(cover(), { key: 'ArrowRight' });
    expect(cover()).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('JournalBook with no entries', () => {
  it('opens on an empty index with a message and inactive controls', () => {
    render(<JournalBook items={[]} layout="spread" />);
    openCover();
    expect(entryTitle()).toBe('Índice');
    expect(screen.getByText('Aún no hay entradas. Empieza la primera.')).toBeInTheDocument();
    expect(previousEntry()).toHaveAttribute('aria-disabled', 'true');
    expect(nextEntry()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('list', { name: 'Juegos del diario' })).not.toBeInTheDocument();
  });

  it('keeps the arrow keys harmless', () => {
    render(<JournalBook items={[]} layout="spread" />);
    openCover();
    fireEvent.keyDown(nextEntry(), { key: 'ArrowRight' });
    expect(screen.getByText('Aún no hay entradas. Empieza la primera.')).toBeInTheDocument();
  });

  it('moves focus into the empty index and still closes', () => {
    render(<JournalBook items={[]} layout="single" />);
    openCover();
    expect(screen.getByRole('group', { name: 'Índice' })).toHaveFocus();
    closeBook();
    expect(cover()).toHaveFocus();
  });

  it('shows the blank facing page only in a spread', () => {
    const spread = render(<JournalBook items={[]} layout="spread" />);
    openCover();
    expect(spread.container.querySelectorAll('.book-page')).toHaveLength(2);
    spread.unmount();
    const single = render(<JournalBook items={[]} layout="single" />);
    openCover();
    expect(single.container.querySelectorAll('.book-page')).toHaveLength(1);
  });
});
