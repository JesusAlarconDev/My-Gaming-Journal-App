import { useState } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { BOOKMARK_LIMIT, type Bookmark, type BookmarkLook } from '@game-journal/contracts';
import type { BookLayout } from '@/lib/book';
import { nextFreeColor } from '@/lib/bookmarks';
import type { JournalItem } from '@/lib/library';
import { allowMotion } from '@/test/motion';
import { render } from '@/test/render';
import { JournalBook } from './JournalBook';
import { COMPLETE_ENTRY, makeItem } from './testItems';

const item = (n: number, title: string) =>
  makeItem({ ...COMPLETE_ENTRY, id: `e${n}`, gameId: `g${n}` }, { id: `g${n}`, title });

// From the oldest entry to the newest, as the journal page hands them over.
const ITEMS = [item(1, 'Hades'), item(2, 'Celeste'), item(3, 'Hollow Knight')];

const bookmark = (entryId: string, look: Partial<BookmarkLook> = {}): Bookmark => ({
  entryId,
  userId: 'u1',
  style: 'ribbon',
  color: 'sage',
  createdAt: '2026-11-26T00:00:00.000Z',
  ...look,
});

interface HarnessProps {
  items?: JournalItem[];
  initial?: Bookmark[];
  layout?: BookLayout;
  openEntryFor?: string;
  failWrites?: boolean;
  onAdd?: (entryId: string) => void;
}

/** The book with bookmarks kept in state, as the page keeps them. */
function Harness({
  items = ITEMS,
  initial = [],
  layout = 'spread',
  openEntryFor,
  failWrites = false,
  onAdd,
}: HarnessProps) {
  const [list, setList] = useState(initial);
  const refuse = () => Promise.reject(new Error('refused'));
  return (
    <JournalBook
      items={items}
      layout={layout}
      openEntryFor={openEntryFor}
      bookmarks={list}
      onAddBookmark={async (entryId) => {
        onAdd?.(entryId);
        if (failWrites) return refuse();
        setList((current) => [...current, bookmark(entryId, { color: nextFreeColor(current) })]);
      }}
      onUpdateBookmark={async (entryId, look) => {
        if (failWrites) return refuse();
        setList((current) =>
          current.map((existing) =>
            existing.entryId === entryId ? { ...existing, ...look } : existing,
          ),
        );
      }}
      onRemoveBookmark={async (entryId) => {
        if (failWrites) return refuse();
        setList((current) => current.filter((existing) => existing.entryId !== entryId));
      }}
    />
  );
}

/**
 * A wide screen (from `md`), still with reduced motion. Tests otherwise run as a phone: the test
 * setup only matches `prefers-reduced-motion`.
 */
function wideScreen() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') || query.includes('min-width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const cover = () => screen.getByRole('button', { name: /Abrir el diario/ });
const heading = () => screen.getByRole('heading', { level: 2 });
const toggle = (title: string) => screen.getByRole('button', { name: `Marcapáginas de ${title}` });
const rail = () => screen.getByRole('navigation', { name: 'Marcapáginas' });
const railNames = () =>
  within(rail())
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);
const tab = (title: string) => within(rail()).getByRole('button', { name: `Ir a ${title}` });
const indexTab = () => within(rail()).getByRole('button', { name: 'Índice' });
const tail = () => document.querySelector('[data-bookmark-tail]');
const live = () => document.querySelector('p[aria-live="polite"]')!;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('JournalBook bookmarks', () => {
  describe('from the index', () => {
    it('puts a bookmark with a toggle at the end of a row and opens its popover', () => {
      render(<Harness />);
      fireEvent.click(cover());
      expect(toggle('Celeste')).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(toggle('Celeste'));
      expect(toggle('Celeste')).toHaveAttribute('aria-pressed', 'true');
      expect(toggle('Celeste')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('dialog', { name: 'Marcapáginas de Celeste' })).toBeInTheDocument();
      expect(tab('Celeste')).toHaveTextContent('Celeste');
      expect(screen.getByText('Marcapáginas: 1 de 8')).toBeInTheDocument();
    });

    it('starts the new bookmark as a ribbon in the next free colour', () => {
      render(<Harness initial={[bookmark('e1', { color: 'sage' })]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      expect(tab('Celeste')).toHaveClass('bookmark--ribbon', 'bookmark--rose');
    });

    it('opens and closes the popover of a bookmark that is already there', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.click(toggle('Celeste'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows a new style and colour on the tab at once', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      fireEvent.click(screen.getByRole('radio', { name: 'Washi tape' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Azul' }));
      expect(tab('Celeste')).toHaveClass('bookmark--washi', 'bookmark--blue');
    });

    it('removes the bookmark at once, without asking, and leaves the focus on the toggle', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      fireEvent.click(screen.getByRole('button', { name: 'Quitar marcapáginas' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(
        within(rail()).queryByRole('button', { name: 'Ir a Celeste' }),
      ).not.toBeInTheDocument();
      expect(toggle('Celeste')).toHaveAttribute('aria-pressed', 'false');
      expect(toggle('Celeste')).toHaveFocus();
    });

    it('closes the popover with Escape and gives the focus back to the toggle', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      fireEvent.keyDown(screen.getByRole('radio', { name: 'Cinta de tela' }), { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(toggle('Celeste')).toHaveFocus();
    });

    it('lets the radios of the popover use the arrow keys without turning the page', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Celeste'));
      fireEvent.keyDown(screen.getByRole('radio', { name: 'Cinta de tela' }), {
        key: 'ArrowRight',
      });
      expect(heading()).toHaveTextContent('Índice');
    });
  });

  describe(`with ${BOOKMARK_LIMIT} bookmarks`, () => {
    const many = Array.from({ length: BOOKMARK_LIMIT + 1 }, (_, n) =>
      item(n + 1, `Juego ${n + 1}`),
    );
    const full = many.slice(0, BOOKMARK_LIMIT).map(({ entry }) => bookmark(entry.id));

    it('does not let one more be put, and says why', () => {
      const onAdd = vi.fn();
      render(<Harness items={many} initial={full} onAdd={onAdd} />);
      fireEvent.click(cover());
      expect(
        screen.getByText(`Marcapáginas: ${BOOKMARK_LIMIT} de ${BOOKMARK_LIMIT}`),
      ).toBeVisible();
      const last = toggle(`Juego ${BOOKMARK_LIMIT + 1}`);
      expect(last).toHaveAttribute('aria-disabled', 'true');
      expect(last).not.toBeDisabled();
      expect(last).toHaveAccessibleDescription(
        `Puedes tener hasta ${BOOKMARK_LIMIT} marcapáginas; quita uno para añadir otro.`,
      );
      fireEvent.click(last);
      expect(onAdd).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('still opens the popover of the ones that are there', () => {
      render(<Harness items={many} initial={full} />);
      fireEvent.click(cover());
      expect(toggle('Juego 1')).toHaveAttribute('aria-disabled', 'false');
      fireEvent.click(toggle('Juego 1'));
      expect(screen.getByRole('dialog', { name: 'Marcapáginas de Juego 1' })).toBeInTheDocument();
    });
  });

  describe(`with ${BOOKMARK_LIMIT} bookmarks, on each screen`, () => {
    const many = Array.from({ length: BOOKMARK_LIMIT }, (_, n) => item(n + 1, `Juego ${n + 1}`));
    const full = many.map(({ entry }) => bookmark(entry.id));
    const bookmarkTabsShown = () => railNames().filter((name) => name !== 'Índice');

    it('shows all of them on a wide screen', () => {
      wideScreen();
      render(<Harness items={many} initial={full} />);
      expect(railNames()).toHaveLength(BOOKMARK_LIMIT); // On the cover, no "Índice" tab.
      fireEvent.click(cover());
      expect(bookmarkTabsShown()).toHaveLength(BOOKMARK_LIMIT);
    });

    it('shows 6 tabs on a phone, "Índice" and the first 5 of the book', () => {
      render(<Harness items={many} initial={full} />);
      fireEvent.click(cover());
      expect(railNames()).toEqual([
        'Índice',
        'Ir a Juego 1',
        'Ir a Juego 2',
        'Ir a Juego 3',
        'Ir a Juego 4',
        'Ir a Juego 5',
      ]);
    });

    it('shows the first 6 on the closed cover of a phone, which has no "Índice" tab', () => {
      render(<Harness items={many} initial={full} />);
      expect(railNames()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Ir a Juego ${n}`));
    });

    it('keeps the others as bookmarks, without a ribbon on their page, on a phone', () => {
      render(<Harness items={many} initial={full} openEntryFor="g7" />);
      expect(heading()).toHaveTextContent('Juego 7');
      expect(tail()).not.toBeInTheDocument();
      fireEvent.click(indexTab());
      expect(toggle('Juego 7')).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('the tabs on the edge of the book', () => {
    it('follow the order of the book, not the order they were put in', () => {
      render(<Harness />);
      fireEvent.click(cover());
      fireEvent.click(toggle('Hollow Knight'));
      fireEvent.click(toggle('Hades'));
      expect(railNames()).toEqual(['Índice', 'Ir a Hades', 'Ir a Hollow Knight']);
    });

    it('have only the "Índice" tab when there is no bookmark', () => {
      render(<Harness />);
      fireEvent.click(cover());
      expect(railNames()).toEqual(['Índice']);
      expect(indexTab()).toHaveAttribute('aria-current', 'page');
    });

    it('go to their entry, mark it as current and keep the focus on the tab', () => {
      render(<Harness initial={[bookmark('e3')]} />);
      fireEvent.click(cover());
      tab('Hollow Knight').focus();
      fireEvent.click(tab('Hollow Knight'));
      expect(heading()).toHaveTextContent('Hollow Knight');
      expect(tab('Hollow Knight')).toHaveAttribute('aria-current', 'page');
      expect(indexTab()).not.toHaveAttribute('aria-current');
      expect(tab('Hollow Knight')).toHaveFocus();
      expect(live()).toHaveTextContent('Entrada 3 de 3: Hollow Knight');
    });

    it('do nothing when their entry is already on show', () => {
      render(<Harness initial={[bookmark('e2')]} layout="single" openEntryFor="g2" />);
      fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
      expect(screen.getByRole('region', { name: 'Segunda página de Celeste' })).toBeInTheDocument();
      fireEvent.click(tab('Celeste'));
      expect(screen.getByRole('region', { name: 'Segunda página de Celeste' })).toBeInTheDocument();
    });

    it('take the book back to the index with the "Índice" tab', () => {
      render(<Harness openEntryFor="g3" />);
      fireEvent.click(indexTab());
      expect(heading()).toHaveTextContent('Índice');
      expect(indexTab()).toHaveAttribute('aria-current', 'page');
    });

    it('ask before leaving an entry with unsaved changes', () => {
      render(<Harness initial={[bookmark('e2')]} openEntryFor="g1" />);
      fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Tu reseña' }), {
        target: { value: 'Algo nuevo' },
      });
      fireEvent.click(tab('Celeste'));
      expect(screen.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Seguir escribiendo' }));
      fireEvent.click(indexTab());
      expect(screen.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Descartar los cambios' }));
      expect(heading()).toHaveTextContent('Índice');
    });

    it('hang from the closed cover too, without the "Índice" tab, and open the book on their entry', () => {
      render(<Harness initial={[bookmark('e2')]} />);
      expect(railNames()).toEqual(['Ir a Celeste']);
      fireEvent.click(tab('Celeste'));
      expect(screen.queryByRole('button', { name: /Abrir el diario/ })).not.toBeInTheDocument();
      expect(heading()).toHaveTextContent('Celeste');
      expect(heading()).toHaveFocus();
      expect(document.querySelector('.book-turn--cover')).not.toBeInTheDocument();
    });
  });

  describe('the rest of the ribbon on the page', () => {
    it('shows on the entry it marks, hidden from assistive technology', () => {
      render(
        <Harness initial={[bookmark('e1', { style: 'washi', color: 'gold' })]} openEntryFor="g1" />,
      );
      expect(tail()).toHaveAttribute('aria-hidden', 'true');
      expect(tail()).toHaveClass('bookmark-tail--washi', 'bookmark--gold');
    });

    it('stays while the entry is edited', () => {
      render(<Harness initial={[bookmark('e1')]} openEntryFor="g1" />);
      fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
      expect(tail()).toBeInTheDocument();
    });

    it('hides while the cover closes over the book', () => {
      allowMotion();
      render(<Harness initial={[bookmark('e1')]} openEntryFor="g1" />);
      expect(tail()).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar el diario' }));
      const coverLayer = document.querySelector('.book-turn--cover')!;
      expect(coverLayer).toHaveAttribute('data-direction', 'close');
      expect(tail()).not.toBeInTheDocument();
      fireEvent.animationEnd(coverLayer);
      expect(cover()).toBeInTheDocument();
    });

    it('is not on other entries, on the index or on the page of a new entry', () => {
      render(<Harness initial={[bookmark('e1')]} openEntryFor="g2" />);
      expect(tail()).not.toBeInTheDocument();
      fireEvent.click(indexTab());
      expect(tail()).not.toBeInTheDocument();
      const pencil = screen
        .getAllByRole('button', { name: 'Nueva entrada' })
        .find((button) => !button.closest('.book-page'))!;
      fireEvent.click(pencil);
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(tail()).not.toBeInTheDocument();
    });
  });

  it('says so when a bookmark cannot be saved', async () => {
    render(<Harness failWrites />);
    fireEvent.click(cover());
    fireEvent.click(toggle('Celeste'));
    expect(
      await screen.findByText('No se pudo guardar el marcapáginas. Inténtalo de nuevo.'),
    ).toBeInTheDocument();
  });

  it('draws no bookmark at all without them, only the "Índice" tab', () => {
    render(<JournalBook items={ITEMS} layout="spread" />);
    fireEvent.click(cover());
    expect(screen.queryByRole('button', { name: /^Marcapáginas de/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Marcapáginas: /)).not.toBeInTheDocument();
    expect(railNames()).toEqual(['Índice']);
  });
});
