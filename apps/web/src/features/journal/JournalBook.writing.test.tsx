import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { openToFirstEntry } from '@/test/book';
import { render } from '@/test/render';
import type { Game, JournalEntry } from '@game-journal/contracts';
import type { BookLayout } from '@/lib/book';
import type { CollectionItem, JournalItem } from '@/lib/library';
import { ServiceError, services } from '@/services';
import { allowMotion } from '@/test/motion';
import { JournalBook } from './JournalBook';
import { COMPLETE_ENTRY, makeItem } from './testItems';

// happy-dom cannot decode a picture: the file goes on as it is.
vi.mock('@/lib/prepareCapture', () => ({ prepareCapture: async (file: Blob) => file }));

// From the oldest entry to the newest: the book opens on Hades, the first, and Celeste is the last.
// Hollow Knight has no entry yet.
const hades = makeItem(
  { ...COMPLETE_ENTRY, id: 'e1', gameId: 'g1', loggedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'g1', title: 'Hades' },
);
const celeste = makeItem(
  { ...COMPLETE_ENTRY, id: 'e2', gameId: 'g2', loggedAt: '2026-02-01T00:00:00.000Z' },
  { id: 'g2', title: 'Celeste' },
);
const hollow: Game = {
  id: 'g3',
  title: 'Hollow Knight',
  source: 'custom',
  platforms: [],
  genres: [],
};
const ITEMS = [hades, celeste];
const COLLECTION: CollectionItem[] = [...ITEMS, { game: hollow }];

const TODAY = () => '2026-11-09';

interface HarnessProps {
  items?: JournalItem[];
  layout?: BookLayout;
}

/** Holds the list like the page does: the book asks to reload and the new list comes back. */
function Harness({ items = ITEMS, layout = 'spread' }: HarnessProps) {
  const [list, setList] = useState(items);
  const everyGame = [...COLLECTION.map((item) => item.game), ...createdGames];
  const collection: CollectionItem[] = everyGame.map((game) => ({
    game,
    entry: list.find((item) => item.game.id === game.id)?.entry,
  }));

  return (
    <JournalBook
      items={list}
      collection={collection}
      layout={layout}
      today={TODAY}
      onSaved={(entry: JournalEntry) => {
        const game = [...COLLECTION.map((item) => item.game), ...createdGames].find(
          (candidate) => candidate.id === entry.gameId,
        );
        if (!game) return;
        setList((current) => {
          const others = current.filter((item) => item.entry.id !== entry.id);
          const merged = [...others, { game, entry }];
          // Same order as the page: oldest first, an edited entry keeps its place.
          return merged.sort(
            (a, b) =>
              a.entry.loggedAt.localeCompare(b.entry.loggedAt) ||
              a.entry.id.localeCompare(b.entry.id),
          );
        });
      }}
    />
  );
}

// The games the service "created" during a test, which the harness adds to the catalogue.
const createdGames: Game[] = [];

function mockWrites() {
  const createEntry = vi
    .spyOn(services.journal, 'createEntry')
    .mockImplementation(async (input) => ({
      id: 'new-1',
      userId: 'u1',
      loggedAt: '2026-11-09T12:00:00.000Z',
      captures: [],
      ...input,
    }));
  const updateEntry = vi
    .spyOn(services.journal, 'updateEntry')
    .mockImplementation(async (id, input) => {
      const found = ITEMS.find((item) => item.entry.id === id)!;
      return { ...found.entry, ...input };
    });
  const createGame = vi.spyOn(services.games, 'createGame').mockImplementation(async (title) => {
    const game: Game = { id: 'custom-1', title, source: 'custom', platforms: [], genres: [] };
    createdGames.push(game);
    return game;
  });
  return { createEntry, updateEntry, createGame };
}

// Queries
const cover = () => screen.getByRole('button', { name: /Abrir el diario/ });
// The floating pencil; the index has a "Nueva entrada" button of its own, inside the page.
const pencil = () =>
  screen
    .getAllByRole('button', { name: 'Nueva entrada' })
    .find((button) => !button.closest('.book-page'))!;
const editPencil = () => screen.getByRole('button', { name: 'Editar esta entrada' });
const close = () => screen.getByRole('button', { name: 'Cerrar el diario' });
const previous = () => screen.getByRole('button', { name: /anterior$/ });
const next = () => screen.getByRole('button', { name: /siguiente$/ });
const controls = () => screen.getByRole('group', { name: 'Navegación del diario' });
const entryTitle = () => screen.getByRole('heading', { level: 2 }).textContent;
const turnLayer = (container: HTMLElement) =>
  container.querySelector('.book-turn:not(.book-turn--cover)');
const coverLayer = (container: HTMLElement) => container.querySelector('.book-turn--cover');
const dialog = () => screen.queryByRole('dialog');
const search = () => screen.getByRole('combobox', { name: 'Juego' });
const status = () => screen.getByRole('combobox', { name: 'Estado' });
const review = () => screen.getByRole('textbox', { name: 'Tu reseña' });
const live = () => document.querySelector('p[aria-live="polite"]')!;

function open(container: HTMLElement) {
  openToFirstEntry(container);
}
function endTurn(container: HTMLElement) {
  fireEvent.animationEnd(container.querySelector('.book-turn__leaf')!);
}
function chooseGame(typed: string, option: RegExp) {
  fireEvent.change(search(), { target: { value: typed } });
  fireEvent.click(screen.getByRole('option', { name: option }));
}
function chooseStatus(value: string) {
  fireEvent.change(status(), { target: { value } });
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
const discardButton = () => screen.getByRole('button', { name: 'Descartar' });
const confirmLeave = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Descartar los cambios' }));
const stay = () => fireEvent.click(screen.getByRole('button', { name: 'Seguir escribiendo' }));

/** Opens the book and the page of a new entry, and finishes any animation. */
function startNew(container: HTMLElement) {
  open(container);
  fireEvent.click(pencil());
  if (turnLayer(container)) endTurn(container);
}

afterEach(() => {
  createdGames.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('JournalBook: the page of a new entry', () => {
  describe('from the open book', () => {
    it('shows "Tu próxima aventura" with the search box, and "Nueva entrada" as the position', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(pencil());
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(search()).toBeInTheDocument();
      expect(within(controls()).getByText('Nueva entrada')).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Nueva entrada' })).toBeInTheDocument();
    });

    it('announces the change and sends the focus to the search box', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(pencil());
      expect(live()).toHaveTextContent('Nueva entrada');
      expect(search()).toHaveFocus();
    });

    it('shows both pages of the entry in a spread, ready to write', () => {
      const { container } = render(<Harness />);
      startNew(container);
      expect(review()).toBeInTheDocument();
      expect(status()).toHaveValue('');
      expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeInTheDocument();
      expect(discardButton()).toBeInTheDocument();
    });

    it('is instant with reduced motion: no leaf is drawn', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(pencil());
      expect(turnLayer(container)).not.toBeInTheDocument();
    });

    it('turns one page, once, whatever the number of entries', () => {
      allowMotion();
      const many = Array.from({ length: 8 }, (_, index) =>
        makeItem(
          {
            id: `m${index}`,
            gameId: `gm${index}`,
            loggedAt: `2026-0${index + 1}-01T00:00:00.000Z`,
          },
          { id: `gm${index}`, title: `Juego ${index}` },
        ),
      );
      const { container } = render(<Harness items={many} />);
      open(container);
      fireEvent.click(pencil());
      expect(container.querySelectorAll('.book-turn:not(.book-turn--cover)')).toHaveLength(1);
      expect(turnLayer(container)).toHaveAttribute('data-direction', 'next');
      endTurn(container);
      expect(turnLayer(container)).not.toBeInTheDocument();
    });

    it('ignores presses while the page turns', () => {
      allowMotion();
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(pencil());
      fireEvent.click(previous());
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      endTurn(container);
    });

    it('cannot be reached with "siguiente" from the last entry', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(next());
      expect(entryTitle()).toBe('Celeste');
      expect(next()).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(next());
      expect(entryTitle()).toBe('Celeste');
    });

    it('does nothing new when the pencil is pressed again on the new page', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(review(), { target: { value: 'texto' } });
      expect(pencil()).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(pencil());
      expect(dialog()).not.toBeInTheDocument();
      expect(review()).toHaveValue('texto');
    });

    it('has no small pencil to edit anything while the new page is written', () => {
      const { container } = render(<Harness />);
      startNew(container);
      expect(screen.queryByRole('button', { name: 'Editar esta entrada' })).not.toBeInTheDocument();
    });
  });

  describe('with an empty journal', () => {
    it('can write the first entry from the open book', () => {
      const { container } = render(<Harness items={[]} />);
      open(container);
      expect(screen.getByText('Aún no hay entradas. Empieza la primera.')).toBeVisible();
      fireEvent.click(pencil());
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(within(controls()).getByText('Nueva entrada')).toBeInTheDocument();
      // Only the index is before it.
      expect(previous()).toHaveAttribute('aria-disabled', 'false');
      expect(next()).toHaveAttribute('aria-disabled', 'true');
    });

    it('goes back to the empty index when the page is discarded', () => {
      const { container } = render(<Harness items={[]} />);
      startNew(container);
      fireEvent.click(discardButton());
      expect(screen.getByText('Aún no hay entradas. Empieza la primera.')).toBeVisible();
      expect(screen.getByRole('heading', { level: 2, name: 'Índice' })).toHaveFocus();
    });

    it('does not offer to edit anything', () => {
      const { container } = render(<Harness items={[]} />);
      open(container);
      expect(screen.queryByRole('button', { name: 'Editar esta entrada' })).not.toBeInTheDocument();
    });
  });

  describe('from the closed cover', () => {
    it('has the same pencil next to the cover, which is still one button that opens the book', () => {
      render(<Harness />);
      expect(pencil()).toBeInTheDocument();
      expect(cover()).toBeInTheDocument();
      expect(cover()).not.toContainElement(pencil());
    });

    it('opens the book on the page of a new entry', () => {
      render(<Harness />);
      fireEvent.click(pencil());
      expect(screen.queryByRole('button', { name: /Abrir el diario/ })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(within(controls()).getByText('Nueva entrada')).toBeInTheDocument();
      expect(search()).toHaveFocus();
    });

    it('uses the opening animation of the cover when there is motion', () => {
      allowMotion();
      const { container } = render(<Harness />);
      fireEvent.click(pencil());
      expect(coverLayer(container)).toBeInTheDocument();
      expect(turnLayer(container)).not.toBeInTheDocument();
      fireEvent.animationEnd(coverLayer(container)!);
      expect(coverLayer(container)).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
    });

    it('opens the empty book on its first page to write', () => {
      render(<Harness items={[]} />);
      fireEvent.click(pencil());
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
    });

    it('does not change how the cover opens: on the index, before the first entry', () => {
      render(<Harness />);
      fireEvent.click(cover());
      expect(entryTitle()).toBe('Índice');
      fireEvent.click(next());
      expect(entryTitle()).toBe('Hades');
      expect(within(controls()).getByText('Entrada 1 de 2')).toBeInTheDocument();
    });

    it('opens on the index again after the new page is discarded and the book is closed', () => {
      const { container } = render(<Harness />);
      fireEvent.click(pencil());
      fireEvent.click(close());
      expect(coverLayer(container)).not.toBeInTheDocument();
      fireEvent.click(cover());
      expect(entryTitle()).toBe('Índice');
    });
  });

  describe('leaving it', () => {
    it('goes back to the last entry with "anterior" when nothing was written', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.click(previous());
      expect(dialog()).not.toBeInTheDocument();
      expect(entryTitle()).toBe('Celeste');
      expect(within(controls()).getByText('Entrada 2 de 2')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Guardar entrada' })).not.toBeInTheDocument();
    });

    it('asks before going back when something was written, and stays if the player says so', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(review(), { target: { value: 'texto' } });
      fireEvent.click(previous());
      expect(dialog()).toBeInTheDocument();
      stay();
      expect(dialog()).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      expect(review()).toHaveValue('texto');
    });

    it('goes back, throwing away what was written, when the player agrees', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(review(), { target: { value: 'texto' } });
      fireEvent.click(previous());
      confirmLeave();
      expect(entryTitle()).toBe('Celeste');
      fireEvent.click(pencil());
      expect(review()).toHaveValue('');
    });

    it('asks before closing the book when something was written', () => {
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      fireEvent.click(close());
      expect(dialog()).toBeInTheDocument();
      confirmLeave();
      expect(screen.getByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
    });

    it('closes the book at once when nothing was written', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.click(close());
      expect(dialog()).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
    });

    it('turns back one page, once, when it goes back to the last entry', () => {
      allowMotion();
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.click(previous());
      expect(container.querySelectorAll('.book-turn:not(.book-turn--cover)')).toHaveLength(1);
      expect(turnLayer(container)).toHaveAttribute('data-direction', 'previous');
      endTurn(container);
    });
  });

  describe('the game', () => {
    it('is chosen from the search box and becomes the heading, with the cover', () => {
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toBeVisible();
      expect(screen.queryByRole('combobox', { name: 'Juego' })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toHaveFocus();
    });

    it('can be changed before saving', () => {
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar de juego' }));
      expect(search()).toBeInTheDocument();
      expect(search()).toHaveFocus();
    });

    it('offers a game that already has an entry as "Ya está en tu diario"', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(search(), { target: { value: 'hades' } });
      expect(screen.getByRole('option', { name: /Ya está en tu diario/ })).toBeInTheDocument();
    });
  });

  describe('"Ir a su entrada"', () => {
    it('goes to the entry of that game with nothing written, without asking', () => {
      const { container } = render(<Harness />);
      startNew(container);
      chooseGameEntry('celeste');
      expect(dialog()).not.toBeInTheDocument();
      expect(entryTitle()).toBe('Celeste');
      expect(within(controls()).getByText('Entrada 2 de 2')).toBeInTheDocument();
    });

    it('turns the page once, backwards, to get there', () => {
      allowMotion();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGameEntry('celeste');
      expect(container.querySelectorAll('.book-turn:not(.book-turn--cover)')).toHaveLength(1);
      expect(turnLayer(container)).toHaveAttribute('data-direction', 'previous');
      endTurn(container);
    });

    it('asks first when something was written, and goes there if the player agrees', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(review(), { target: { value: 'texto' } });
      chooseGameEntry('celeste');
      expect(dialog()).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
      confirmLeave();
      expect(entryTitle()).toBe('Celeste');
    });

    it('stays on the page when the player says so', () => {
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(review(), { target: { value: 'texto' } });
      chooseGameEntry('celeste');
      stay();
      expect(review()).toHaveValue('texto');
      expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
    });
  });
});

function chooseGameEntry(typed: string) {
  fireEvent.change(search(), { target: { value: typed } });
  fireEvent.click(screen.getByRole('option', { name: /Ya está en tu diario/ }));
}

describe('JournalBook: editing an entry', () => {
  it('has a small pencil, "Editar esta entrada", next to the close button', () => {
    const { container } = render(<Harness />);
    open(container);
    expect(editPencil()).toBeInTheDocument();
    expect(close()).toBeInTheDocument();
    expect(editPencil()).not.toBe(close());
  });

  it('opens the entry for writing with its current values', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    expect(review()).toHaveValue(COMPLETE_ENTRY.review);
    expect(screen.getByRole('textbox', { name: '¿Qué te gustó?' })).toHaveValue(
      COMPLETE_ENTRY.likedText,
    );
    expect(status()).toHaveValue('completed');
    expect(
      within(screen.getByRole('group', { name: 'Valoración' })).getByRole('radio', {
        name: '4 de 5 estrellas',
      }),
    ).toBeChecked();
    expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeInTheDocument();
  });

  it('keeps the game as a plain title that cannot be changed', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Juego' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cambiar de juego' })).not.toBeInTheDocument();
  });

  it('puts the focus on the first field', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    const first = document.activeElement as HTMLElement;
    expect(first).toBeInstanceOf(HTMLInputElement);
    expect(screen.getByRole('group', { name: 'Valoración' })).toContainElement(first);
  });

  it('leaves the titles room on the right for the two pencils', () => {
    const { container } = render(<Harness />);
    open(container);
    expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toHaveClass('pr-28');
  });

  it('is done one entry at a time: no small pencil while editing', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    expect(screen.queryByRole('button', { name: 'Editar esta entrada' })).not.toBeInTheDocument();
  });

  it('asks before going to the new page from an edit that has changes', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    fireEvent.change(review(), { target: { value: 'otra' } });
    fireEvent.click(pencil());
    expect(dialog()).toBeInTheDocument();
    stay();
    expect(review()).toHaveValue('otra');
    expect(screen.queryByRole('heading', { name: 'Tu próxima aventura' })).not.toBeInTheDocument();
  });

  it('goes to the new page from an edit with nothing changed, without asking', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    fireEvent.click(pencil());
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
  });

  it('goes to the new page from an edit once the player agrees to lose the changes', () => {
    const { container } = render(<Harness />);
    open(container);
    fireEvent.click(editPencil());
    fireEvent.change(review(), { target: { value: 'otra' } });
    fireEvent.click(pencil());
    confirmLeave();
    expect(screen.getByRole('heading', { level: 2, name: 'Tu próxima aventura' })).toBeVisible();
    expect(review()).toHaveValue('');
  });

  describe('leaving the edit', () => {
    it('does not move to another entry without saving or discarding', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.change(review(), { target: { value: 'otra' } });
      fireEvent.click(next());
      expect(dialog()).toBeInTheDocument();
      stay();
      expect(review()).toHaveValue('otra');
      expect(within(controls()).getByText('Entrada 1 de 2')).toBeInTheDocument();
    });

    it('moves to the other entry when nothing was changed', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.click(next());
      expect(dialog()).not.toBeInTheDocument();
      expect(entryTitle()).toBe('Celeste');
      expect(screen.queryByRole('button', { name: 'Guardar entrada' })).not.toBeInTheDocument();
    });

    it('asks before closing the book', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.change(review(), { target: { value: 'otra' } });
      fireEvent.click(close());
      expect(dialog()).toBeInTheDocument();
    });

    it('discards with no changes at once and shows the entry again', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.click(discardButton());
      expect(dialog()).not.toBeInTheDocument();
      expect(entryTitle()).toBe('Hades');
      expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toHaveFocus();
      expect(editPencil()).toBeInTheDocument();
    });

    it('discards with changes only after asking, and the entry is as it was', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.change(review(), { target: { value: 'otra' } });
      fireEvent.click(discardButton());
      expect(dialog()).toBeInTheDocument();
      confirmLeave();
      expect(screen.getByText(COMPLETE_ENTRY.review!)).toBeInTheDocument();
      expect(screen.queryByText('otra')).not.toBeInTheDocument();
    });

    it('keeps the arrow keys for the fields: they do not turn pages while writing', () => {
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.keyDown(review(), { key: 'ArrowLeft' });
      expect(dialog()).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toBeVisible();
      expect(review()).toBeInTheDocument();
    });
  });
});

describe('JournalBook: saving', () => {
  describe('a new entry', () => {
    it('creates it, shows it as the last one in reading mode and announces it', async () => {
      const { createEntry } = mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      chooseStatus('playing');
      fireEvent.change(review(), { target: { value: 'Prometedor.' } });
      save();

      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(createEntry).toHaveBeenCalledTimes(1);
      expect(createEntry).toHaveBeenCalledWith({
        gameId: 'g3',
        status: 'playing',
        review: 'Prometedor.',
      });
      expect(entryTitle()).toBe('Hollow Knight');
      expect(within(controls()).getByText('Entrada 3 de 3')).toBeInTheDocument();
      expect(screen.getByText('Prometedor.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Guardar entrada' })).not.toBeInTheDocument();
      // The announcement and the focus come one render after the book leaves the writing mode.
      await waitFor(() => expect(live()).toHaveTextContent('Entrada guardada: Hollow Knight'));
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toHaveFocus();
    });

    it('is the last of the book: "siguiente" stays inactive and "anterior" leads to the old last one', async () => {
      mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      chooseStatus('playing');
      save();
      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(next()).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(previous());
      expect(entryTitle()).toBe('Celeste');
    });

    it('creates the game of a title the player typed, only when saving', async () => {
      const { createEntry, createGame } = mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      fireEvent.change(search(), { target: { value: 'Mi juego' } });
      fireEvent.click(screen.getByRole('option', { name: /Añadir «Mi juego» como juego nuevo/ }));
      expect(createGame).not.toHaveBeenCalled();
      chooseStatus('completed');
      save();
      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(createGame).toHaveBeenCalledWith('Mi juego');
      expect(createEntry).toHaveBeenCalledWith(expect.objectContaining({ gameId: 'custom-1' }));
      expect(entryTitle()).toBe('Mi juego');
    });

    it('creates a single entry when the button is pressed twice in a row', async () => {
      const { createEntry } = mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      chooseStatus('playing');
      const button = screen.getByRole('button', { name: 'Guardar entrada' });
      fireEvent.click(button);
      fireEvent.click(button);
      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(createEntry).toHaveBeenCalledTimes(1);
    });

    it('shows the errors next to the fields, saves nothing and sends the focus to the first one', async () => {
      const { createEntry } = mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      save();
      await waitFor(() => expect(search()).toBeInvalid());
      expect(search()).toHaveAccessibleDescription('Elige un juego.');
      expect(status()).toBeInvalid();
      expect(status()).toHaveAccessibleDescription('Elige un estado.');
      expect(createEntry).not.toHaveBeenCalled();
      await waitFor(() => expect(search()).toHaveFocus());
    });

    it('sends the focus to the status when the game is already chosen', async () => {
      mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      save();
      await waitFor(() => expect(status()).toHaveFocus());
      expect(status()).toBeInvalid();
    });

    it('clears the error of a field as soon as the player fixes it', async () => {
      mockWrites();
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      save();
      await waitFor(() => expect(status()).toBeInvalid());
      chooseStatus('playing');
      expect(status()).toBeValid();
    });

    it('keeps everything that was written when the service fails, and says so', async () => {
      const { createEntry } = mockWrites();
      createEntry.mockRejectedValueOnce(new Error('network'));
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      chooseStatus('playing');
      fireEvent.change(review(), { target: { value: 'Prometedor.' } });
      save();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No se pudo guardar. Inténtalo de nuevo.',
      );
      expect(review()).toHaveValue('Prometedor.');
      expect(status()).toHaveValue('playing');
      expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toBeVisible();

      // Trying again works.
      save();
      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(createEntry).toHaveBeenCalledTimes(2);
    });

    it('says the game already has an entry when the service refuses a second one', async () => {
      const { createEntry } = mockWrites();
      createEntry.mockRejectedValueOnce(new ServiceError('duplicate_entry', 'duplicate'));
      const { container } = render(<Harness />);
      startNew(container);
      chooseGame('hollow', /Hollow Knight/);
      chooseStatus('playing');
      save();
      expect(await screen.findByText('Ya tienes una entrada de este juego.')).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('an edited entry', () => {
    it('updates it keeping its place, shows it again and announces it', async () => {
      const { updateEntry } = mockWrites();
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.change(review(), { target: { value: 'Mejor aún.' } });
      chooseStatus('on_hold');
      save();

      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(updateEntry).toHaveBeenCalledTimes(1);
      expect(updateEntry.mock.calls[0]![0]).toBe('e1');
      expect(updateEntry.mock.calls[0]![1]).toMatchObject({
        review: 'Mejor aún.',
        status: 'on_hold',
      });
      expect(screen.getByText('Mejor aún.')).toBeInTheDocument();
      expect(within(controls()).getByText('Entrada 1 de 2')).toBeInTheDocument();
      await waitFor(() => expect(live()).toHaveTextContent('Entrada guardada: Hades'));
      expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toHaveFocus();
    });

    it('can be saved without changes', async () => {
      const { updateEntry } = mockWrites();
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      save();
      await screen.findByRole('button', { name: 'Editar esta entrada' });
      expect(updateEntry).toHaveBeenCalledTimes(1);
      expect(entryTitle()).toBe('Hades');
    });

    it('keeps what was written when the service fails', async () => {
      const { updateEntry } = mockWrites();
      updateEntry.mockRejectedValueOnce(new Error('network'));
      const { container } = render(<Harness />);
      open(container);
      fireEvent.click(editPencil());
      fireEvent.change(review(), { target: { value: 'Mejor aún.' } });
      save();
      expect(await screen.findByRole('alert')).toBeVisible();
      expect(review()).toHaveValue('Mejor aún.');
    });
  });
});

describe('JournalBook: one page at a time', () => {
  it('writes the first page and then the second, and keeps what was written when it goes back', () => {
    const { container } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    expect(within(controls()).getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Estado' })).not.toBeInTheDocument();
    chooseGame('hollow', /Hollow Knight/);
    fireEvent.change(review(), { target: { value: 'Una joya.' } });

    fireEvent.click(next());
    expect(within(controls()).getByText('Nueva entrada · Página 2 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Tu reseña' })).not.toBeInTheDocument();
    chooseStatus('playing');
    expect(next()).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(previous());
    expect(dialog()).not.toBeInTheDocument();
    expect(review()).toHaveValue('Una joya.');
    fireEvent.click(next());
    expect(status()).toHaveValue('playing');
  });

  it('asks before leaving the new page backwards from its first page', () => {
    const { container } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    chooseGame('hollow', /Hollow Knight/);
    fireEvent.click(previous());
    expect(dialog()).toBeInTheDocument();
  });

  it('turns to the page of the first error when saving', async () => {
    const { createEntry } = mockWrites();
    const { container } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    chooseGame('hollow', /Hollow Knight/);
    save();
    await waitFor(() => expect(status()).toHaveFocus());
    expect(within(controls()).getByText('Nueva entrada · Página 2 de 2')).toBeInTheDocument();
    expect(createEntry).not.toHaveBeenCalled();
  });

  it('turns back to the first page for an error of the game', async () => {
    mockWrites();
    const { container } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    fireEvent.click(next());
    chooseStatus('playing');
    save();
    await waitFor(() => expect(search()).toHaveFocus());
    expect(within(controls()).getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
  });

  it('keeps the draft and the page when the book becomes wide and narrow again', () => {
    const { container, rerender } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    chooseGame('hollow', /Hollow Knight/);
    fireEvent.change(review(), { target: { value: 'Una joya.' } });
    fireEvent.click(next());
    chooseStatus('completed');

    rerender(<Harness layout="spread" />);
    expect(review()).toHaveValue('Una joya.');
    expect(status()).toHaveValue('completed');

    rerender(<Harness layout="single" />);
    expect(status()).toHaveValue('completed');
    expect(within(controls()).getByText('Nueva entrada · Página 2 de 2')).toBeInTheDocument();
    fireEvent.click(previous());
    expect(review()).toHaveValue('Una joya.');
  });

  it('keeps an edit in progress across the same change', () => {
    const { container, rerender } = render(<Harness layout="spread" />);
    open(container);
    fireEvent.click(editPencil());
    fireEvent.change(review(), { target: { value: 'Mejor aún.' } });

    rerender(<Harness layout="single" />);
    expect(review()).toHaveValue('Mejor aún.');
    expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeInTheDocument();

    rerender(<Harness layout="spread" />);
    expect(review()).toHaveValue('Mejor aún.');
  });

  it('shows the actions under the book on both pages', () => {
    const { container } = render(<Harness layout="single" />);
    open(container);
    fireEvent.click(pencil());
    expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeVisible();
    fireEvent.click(next());
    expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeVisible();
    expect(discardButton()).toBeVisible();
  });
});

describe('JournalBook: captures while writing (013)', () => {
  const picture = () => new File(['x'], 'shot.png', { type: 'image/png' });
  const capture = (id: string) => ({ id, url: `/${id}?full`, thumbUrl: `/${id}` });
  const withCaptures = [
    { ...hades, entry: { ...hades.entry, captures: [capture('a'), capture('b')] } },
    celeste,
  ];
  const saveButton = () => screen.getByRole('button', { name: 'Guardar entrada' });
  const choose = () =>
    fireEvent.change(screen.getByTestId('capture-file'), { target: { files: [picture()] } });
  const shown = () =>
    within(screen.getByRole('group', { name: 'Capturas' }))
      .queryAllByRole('img')
      .map((image) => image.getAttribute('src'));

  function startEditing(items: JournalItem[] = withCaptures, layout: BookLayout = 'spread') {
    const view = render(<Harness items={items} layout={layout} />);
    open(view.container);
    fireEvent.click(editPencil());
    return view;
  }

  it('does not save while a capture is uploading, and then saves it with the entry', async () => {
    const { updateEntry } = mockWrites();
    let finish!: (value: ReturnType<typeof capture>) => void;
    vi.spyOn(services.captures, 'upload').mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    startEditing();
    choose();
    const waiting = 'Esperando a que terminen de subirse las capturas';
    expect(await screen.findByText(waiting)).toBeInTheDocument();
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    expect(saveButton()).toHaveAccessibleDescription(waiting);
    fireEvent.click(saveButton());
    expect(updateEntry).not.toHaveBeenCalled();

    await waitFor(() => expect(finish).toBeDefined());
    finish(capture('c'));
    await waitFor(() => expect(saveButton()).toHaveAttribute('aria-disabled', 'false'));
    expect(shown()).toEqual(['/a', '/b', '/c']);
    save();
    await waitFor(() =>
      expect(updateEntry).toHaveBeenCalledWith(
        'e1',
        expect.objectContaining({ captureIds: ['a', 'b', 'c'] }),
      ),
    );
  });

  it('asks before leaving with a capture added and not saved', async () => {
    vi.spyOn(services.captures, 'upload').mockResolvedValueOnce(capture('c'));
    startEditing();
    choose();
    await waitFor(() => expect(shown()).toHaveLength(3));
    fireEvent.click(discardButton());
    expect(dialog()).toBeInTheDocument();
  });

  it('removes a saved capture at once and leaves with nothing to lose', async () => {
    const remove = vi
      .spyOn(services.journal, 'removeCapture')
      .mockResolvedValueOnce({ ...withCaptures[0]!.entry, captures: [capture('b')] });
    startEditing();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar captura 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar captura' }));
    await waitFor(() => expect(shown()).toEqual(['/b']));
    expect(remove).toHaveBeenCalledWith('e1', 'a');
    fireEvent.click(discardButton());
    expect(dialog()).not.toBeInTheDocument();
  });

  it('does not turn the page with the arrows while a capture is on show', () => {
    const view = render(<Harness items={withCaptures} />);
    open(view.container);
    fireEvent.click(screen.getByRole('button', { name: 'Ver captura 1 de Hades en grande' }));
    const viewer = screen.getByRole('dialog', { name: 'Capturas de Hades' });
    fireEvent.keyDown(within(viewer).getByRole('button', { name: 'Cerrar la captura' }), {
      key: 'ArrowRight',
    });
    expect(entryTitle()).toBe('Hades');
    expect(within(viewer).getByText('2 de 2')).toBeInTheDocument();
  });

  it('turns a narrow book to the captures when a save says one is not there any more', async () => {
    vi.spyOn(services.journal, 'updateEntry').mockRejectedValueOnce(
      new ServiceError('invalid', 'x', [{ field: 'captureIds.0', message: 'x' }]),
    );
    startEditing(withCaptures, 'single');
    fireEvent.click(next());
    expect(status()).toBeInTheDocument();
    save();
    expect(
      await screen.findByText('Una captura ya no estaba disponible; vuelve a añadirla.'),
    ).toBeInTheDocument();
    expect(shown()).toEqual(['/b']);
  });
});
