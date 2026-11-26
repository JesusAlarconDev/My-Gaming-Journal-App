import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { allowMotion } from '@/test/motion';
import { renderApp } from '@/test/renderRoutes';
import { CollectionPage } from '../collection/CollectionPage';
import { JournalPage } from './JournalPage';

// The sample journal, from the oldest entry to the newest:
// 1 Disco Elysium, 2 Hollow Knight, 3 Celeste, 4 Hades, 5 Zelda, 6 Stardew Valley.
// Tests have no layout to measure, so the book shows one page at a time.
const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const arrive = (state: unknown) => renderApp(pages, { pathname: '/journal', state });
const openAt = (gameId: string) => arrive({ openEntryGameId: gameId });

const heading = (name: string) => screen.findByRole('heading', { level: 2, name });
const trash = () => screen.getByRole('button', { name: 'Eliminar esta entrada' });
const confirm = () => screen.getByRole('button', { name: 'Eliminar entrada' });
const undo = () => screen.getByRole('button', { name: 'Deshacer' });
const controls = () => screen.getByRole('group', { name: 'Navegación del diario' });
const dialog = () => screen.queryByRole('dialog');
const position = (text: string) => within(controls()).getByText(text);

/** Asks to remove the entry on show and confirms. */
async function removeShown() {
  fireEvent.click(trash());
  fireEvent.click(confirm());
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('JournalPage: the trash button', () => {
  it('is on an entry that is being read, next to the pencil that edits it', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    expect(trash()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar esta entrada' })).toBeInTheDocument();
  });

  it('is not there while an entry is being edited, nor on the page of a new entry', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');

    fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
    expect(screen.queryByRole('button', { name: 'Eliminar esta entrada' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(trash()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nueva entrada' }));
    expect(screen.queryByRole('button', { name: 'Eliminar esta entrada' })).not.toBeInTheDocument();
  });

  it('asks first, naming the game, and keeps the focus on the safe answer', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    trash().focus();
    fireEvent.click(trash());

    const question = screen.getByRole('dialog', { name: '¿Eliminar la entrada de Hades?' });
    expect(question).toHaveAccessibleDescription(/Hades seguirá en tu colección/);
    expect(question).toHaveAccessibleDescription(/podrás deshacerlo/);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('removes nothing with "Cancelar" or Escape, and gives the focus back to the button', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    const button = trash();

    button.focus();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(dialog()).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    fireEvent.click(button);
    const question = screen.getByRole('dialog');
    act(() => {
      question.dispatchEvent(new Event('cancel', { cancelable: true })); // What Escape does.
    });
    expect(dialog()).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    expect(services.journal.deleteEntry).not.toHaveBeenCalled();
    expect(await services.journal.listEntries()).toHaveLength(6);
  });
});

describe('JournalPage: removing an entry', () => {
  it('shows the previous entry, leaves the game, moves the focus and offers to undo', async () => {
    const { fast } = useFastServices();
    openAt('game-hades');
    await heading('Hades');
    expect(position('Entrada 4 de 6 · Página 1 de 2')).toBeInTheDocument();

    await removeShown();

    const celeste = await heading('Celeste');
    await waitFor(() => expect(celeste).toHaveFocus());
    expect(position('Entrada 3 de 5 · Página 1 de 2')).toBeInTheDocument();
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByText('Entrada eliminada: Hades')).toBeInTheDocument();
    expect(undo()).toBeInTheDocument();

    expect((await fast.journal.listEntries()).map((entry) => entry.gameId)).not.toContain(
      'game-hades',
    );
    expect(await fast.games.getGame('game-hades')).toBeDefined(); // The game is still there.
  });

  it('shows the index, the page before it, when the first one is removed', async () => {
    useFastServices();
    openAt('game-disco');
    await heading('Disco Elysium');
    await removeShown();
    const index = await heading('Índice');
    await waitFor(() => expect(index).toHaveFocus());
    expect(position('Índice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disco Elysium' })).not.toBeInTheDocument();
  });

  it('shows the new last entry when the last one is removed', async () => {
    useFastServices();
    openAt('game-stardew');
    await heading('Stardew Valley');
    await removeShown();
    await heading('The Legend of Zelda: Breath of the Wild');
    expect(position('Entrada 5 de 5 · Página 1 de 2')).toBeInTheDocument();
  });

  it('does not play the page-turning animation', async () => {
    allowMotion();
    useFastServices();
    const { container } = openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');
    expect(container.querySelector('.book-turn')).not.toBeInTheDocument();
  });

  it('removes only once if the button is pressed twice', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    fireEvent.click(trash());
    fireEvent.click(confirm());
    fireEvent.click(confirm());
    await heading('Celeste');
    expect(services.journal.deleteEntry).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open and busy until the data is read again', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    fireEvent.click(trash());
    fireEvent.click(confirm());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(confirm()).toHaveAttribute('aria-disabled', 'true');
    await heading('Celeste');
    expect(dialog()).not.toBeInTheDocument();
  });

  it('removes nothing, says so and can try again when the service fails', async () => {
    const { fast } = useFastServices();
    vi.mocked(services.journal.deleteEntry).mockRejectedValueOnce(new Error('boom'));
    openAt('game-hades');
    await heading('Hades');

    await removeShown();
    expect(
      await screen.findByText('No se pudo eliminar la entrada. Inténtalo de nuevo.'),
    ).toBeInTheDocument();
    expect(dialog()).not.toBeInTheDocument();
    expect(await heading('Hades')).toBeVisible();
    expect(await fast.journal.listEntries()).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();

    await removeShown();
    await heading('Celeste');
    expect(await fast.journal.listEntries()).toHaveLength(5);
  });

  it('leaves an empty index when the only entry is removed', async () => {
    const { fast } = useFastServices();
    for (const id of ['entry-1', 'entry-2', 'entry-3', 'entry-4', 'entry-5']) {
      await fast.journal.deleteEntry(id);
    }
    openAt('game-disco');
    await heading('Disco Elysium');
    await removeShown();

    expect(await screen.findByText('Aún no hay entradas. Empieza la primera.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Índice' })).toHaveFocus(),
    );
    expect(screen.getAllByRole('button', { name: 'Nueva entrada' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Eliminar esta entrada' })).not.toBeInTheDocument();
    expect(undo()).toBeInTheDocument();
  });

  it('keeps working, in memory, when the changes cannot be kept', async () => {
    const { fast } = useFastServices({ failWrites: true });
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');
    expect(await fast.journal.listEntries()).toHaveLength(5);
    expect(
      screen.getByText(
        'No se pueden guardar los cambios en este navegador: se perderán al cerrar la página.',
      ),
    ).toBeVisible();
  });
});

describe('JournalPage: undoing the removal of an entry', () => {
  it('takes the book back to the entry, as it was, and announces it', async () => {
    const { fast } = useFastServices();
    const before = await fast.journal.listEntries();
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');

    fireEvent.click(undo());

    const hades = await heading('Hades');
    await waitFor(() => expect(hades).toHaveFocus());
    expect(position('Entrada 4 de 6 · Página 1 de 2')).toBeInTheDocument();
    expect(screen.queryByText('Entrada eliminada: Hades')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    // Announced by the book's own polite region (the capture counter has one too).
    expect(
      screen.getByText('Entrada restaurada: Hades').closest('[aria-live="polite"]'),
    ).not.toBeNull();
    expect(await fast.journal.listEntries()).toEqual(before); // Same ids, dates and order.
  });

  it('brings the book out of the empty state', async () => {
    const { fast } = useFastServices();
    for (const id of ['entry-1', 'entry-2', 'entry-3', 'entry-4', 'entry-5']) {
      await fast.journal.deleteEntry(id);
    }
    openAt('game-disco');
    await heading('Disco Elysium');
    await removeShown();
    await screen.findByText('Aún no hay entradas. Empieza la primera.');

    fireEvent.click(undo());
    const disco = await heading('Disco Elysium');
    await waitFor(() => expect(disco).toHaveFocus());
    expect(screen.queryByText('Aún no hay entradas. Empieza la primera.')).not.toBeInTheDocument();
  });

  it('only undoes the last removal', async () => {
    const { fast } = useFastServices();
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');
    await removeShown();
    await heading('Hollow Knight');
    expect(screen.queryByText('Entrada eliminada: Hades')).not.toBeInTheDocument();
    expect(screen.getByText('Entrada eliminada: Celeste')).toBeInTheDocument();

    fireEvent.click(undo());
    await heading('Celeste');
    expect((await fast.journal.listEntries()).map((entry) => entry.gameId)).not.toContain(
      'game-hades',
    );
  });

  it('asks before leaving a page that is being written, and does nothing if the player stays', async () => {
    const { fast } = useFastServices();
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');

    fireEvent.click(screen.getByRole('button', { name: 'Nueva entrada' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'elden' },
    });
    fireEvent.click(screen.getByRole('option', { name: /Elden Ring/ }));

    fireEvent.click(undo());
    expect(screen.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir escribiendo' }));
    await act(async () => {}); // The first press has finished, so "Deshacer" accepts another.
    expect(services.journal.restoreEntry).not.toHaveBeenCalled();
    expect(undo()).toBeInTheDocument(); // Still on offer.

    fireEvent.click(undo());
    fireEvent.click(screen.getByRole('button', { name: 'Descartar los cambios' }));
    expect(await heading('Hades')).toBeVisible();
    expect((await fast.journal.listEntries()).map((entry) => entry.gameId)).toContain('game-hades');
  });

  it('says why it cannot, and loses or duplicates nothing, when the game has another entry now', async () => {
    const { fast } = useFastServices();
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');
    await fast.journal.createEntry({ gameId: 'game-hades', status: 'backlog' });

    fireEvent.click(undo());

    expect(
      await screen.findByText('No se puede deshacer: ya hay una entrada para ese juego.'),
    ).toBeInTheDocument();
    const entries = await fast.journal.listEntries();
    expect(entries.filter((entry) => entry.gameId === 'game-hades')).toHaveLength(1);
    expect(entries).toHaveLength(6);
  });

  it('says it cannot undo when the service no longer has the entry', async () => {
    useFastServices();
    openAt('game-hades');
    await heading('Hades');
    await removeShown();
    await heading('Celeste');
    await services.games.deleteGame('game-hades');

    fireEvent.click(undo());
    expect(await screen.findByText('Ya no se puede deshacer.')).toBeInTheDocument();
  });
});

describe('JournalPage: arriving for something that was removed', () => {
  it.each([
    ['opening its entry', 'openEntryGameId'],
    ['writing its entry', 'newEntryGameId'],
  ])('shows the closed book for a game removed before %s', async (_name, key) => {
    const { fast } = useFastServices();
    await fast.games.deleteGame('game-hades');
    const { router } = arrive({ [key]: 'game-hades' });
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
  });

  it('shows the closed book for the entry of a game whose entry was removed', async () => {
    const { fast } = useFastServices();
    await fast.journal.deleteEntry('entry-3');
    arrive({ openEntryGameId: 'game-hades' });
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
  });
});
