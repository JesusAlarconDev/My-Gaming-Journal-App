import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { openToFirstEntry } from '@/test/book';
import { renderApp } from '@/test/renderRoutes';
import { CollectionPage } from '../collection/CollectionPage';
import { JournalPage } from './JournalPage';

// Tests have no layout to measure, so the book is one page at a time: the first page has the game,
// the rating and the review; the second one has the status.
const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const openBook = async () => {
  await screen.findByRole('button', { name: /Abrir el diario/ });
  openToFirstEntry();
};
const pencil = () => screen.getByRole('button', { name: 'Nueva entrada' });
const controls = () => screen.getByRole('group', { name: 'Navegación del diario' });
const dialog = () => screen.queryByRole('dialog');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('JournalPage: writing an entry', () => {
  it('creates a complete entry through the real services and shows it as the last one', async () => {
    const { fast, storage } = useFastServices();
    renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    const book = screen.getByRole('group', { name: /Nueva entrada/ });

    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'elden' },
    });
    fireEvent.click(screen.getByRole('option', { name: /Elden Ring/ }));
    fireEvent.click(screen.getByRole('radio', { name: '5 de 5 estrellas' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Tu reseña' }), {
      target: { value: 'Enorme.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
      target: { value: 'playing' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));

    await screen.findByRole('button', { name: 'Editar esta entrada' });
    expect(screen.getByRole('heading', { level: 2, name: 'Elden Ring' })).toBeVisible();
    expect(within(controls()).getByText('Entrada 7 de 7 · Página 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('Enorme.')).toBeInTheDocument();

    // The service holds it and the storage has it.
    const entries = await fast.journal.listEntries();
    expect(entries).toHaveLength(7);
    expect(entries.find((entry) => entry.gameId === 'game-elden-ring')).toMatchObject({
      rating: 5,
      status: 'playing',
      review: 'Enorme.',
    });
    expect(storage.data.has('game-journal:v1')).toBe(true);

    // The book was never taken down to load again: no loading state, and the same element.
    expect(screen.queryByText('Cargando…')).not.toBeInTheDocument();
    expect(book.isConnected).toBe(true);
  });

  it('refreshes the data after saving, so the Collection shows the new entry', async () => {
    useFastServices();
    const { router } = renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'portal' },
    });
    fireEvent.click(screen.getByRole('option', { name: /Portal 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
      target: { value: 'completed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
    await screen.findByRole('button', { name: 'Editar esta entrada' });
    await act(async () => {}); // Let the page learn that nothing is left unsaved.

    await router.navigate('/collection');
    const card = (await screen.findByRole('heading', { level: 3, name: 'Portal 2' })).closest(
      'article',
    )!;
    expect(within(card).getByText('Completado')).toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: /Escribir entrada/ })).not.toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Ver en el diario/ })).toBeInTheDocument();
  });
});

describe('JournalPage: leaving the view', () => {
  it('goes away at once when nothing was written', async () => {
    useFastServices();
    const { router } = renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    expect(dialog()).not.toBeInTheDocument();
  });

  it('asks first when there is something written, and stays if the player says so', async () => {
    useFastServices();
    const { router } = renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    fireEvent.change(screen.getByRole('textbox', { name: 'Tu reseña' }), {
      target: { value: 'texto' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));

    const question = await screen.findByRole('dialog', { name: '¿Descartar los cambios?' });
    expect(question).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir escribiendo' }));
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/journal');
    expect(screen.getByRole('textbox', { name: 'Tu reseña' })).toHaveValue('texto');
  });

  it('goes on to where the player was heading when they agree to lose it', async () => {
    useFastServices();
    const { router } = renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    fireEvent.change(screen.getByRole('textbox', { name: 'Tu reseña' }), {
      target: { value: 'texto' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar los cambios' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
  });

  it('does not ask once the entry is saved', async () => {
    useFastServices();
    const { router } = renderApp(pages);
    await openBook();
    fireEvent.click(pencil());
    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'journey' },
    });
    fireEvent.click(screen.getByRole('option', { name: /Journey/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
      target: { value: 'completed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
    await screen.findByRole('button', { name: 'Editar esta entrada' });
    // The page learns that nothing is left unsaved one render after the book does; a person is
    // never that quick, but a test is.
    await act(async () => {});

    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    expect(dialog()).not.toBeInTheDocument();
  });
});

describe('JournalPage: arriving from the Collection', () => {
  const arrive = (state: unknown) => renderApp(pages, { pathname: '/journal', state });

  it('opens the book on the new page with the game chosen, and clears the state', async () => {
    useFastServices();
    const { router } = arrive({ newEntryGameId: 'game-elden-ring' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Elden Ring' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Abrir el diario/ })).not.toBeInTheDocument();
    expect(within(controls()).getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Juego' })).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/journal');
  });

  it('does not make the choice a change that needs asking about', async () => {
    useFastServices();
    const { router } = arrive({ newEntryGameId: 'game-elden-ring' });
    await screen.findByRole('heading', { level: 2, name: 'Elden Ring' });
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
  });

  it('ignores a game that already has an entry, but still clears the state', async () => {
    useFastServices();
    const { router } = arrive({ newEntryGameId: 'game-hades' });
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tu próxima aventura' })).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
  });

  it.each([
    ['unknown game', { newEntryGameId: 'nope' }],
    ['no state', null],
    ['other state', { x: 1 }],
  ])('shows the closed book with %s', async (_name, state) => {
    useFastServices();
    arrive(state);
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
  });

  it('does not open the new page again when the player comes back to the journal', async () => {
    useFastServices();
    const { router } = arrive({ newEntryGameId: 'game-elden-ring' });
    await screen.findByRole('heading', { level: 2, name: 'Elden Ring' });
    await waitFor(() => expect(router.state.location.state).toBeNull());
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    await router.navigate(-1);
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
  });
});

describe('JournalPage: arriving from the Collection to open an entry', () => {
  const arrive = (state: unknown) => renderApp(pages, { pathname: '/journal', state });

  it('opens the book on the entry of the game, and clears the state', async () => {
    useFastServices();
    const { router } = arrive({ openEntryGameId: 'game-hades' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Hades' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Abrir el diario/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tu próxima aventura' })).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/journal');
  });

  it('puts the focus on the heading of the entry', async () => {
    useFastServices();
    arrive({ openEntryGameId: 'game-celeste' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Celeste' })).toHaveFocus();
  });

  it('does not open the entry again when the player comes back to the journal', async () => {
    useFastServices();
    const { router } = arrive({ openEntryGameId: 'game-hades' });
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    await waitFor(() => expect(router.state.location.state).toBeNull());
    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    await router.navigate(-1);
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
  });

  it('shows the closed book for a game without an entry, and still clears the state', async () => {
    useFastServices();
    const { router } = arrive({ openEntryGameId: 'game-elden-ring' });
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
  });

  it('shows the closed book for an unknown game', async () => {
    useFastServices();
    arrive({ openEntryGameId: 'nope' });
    expect(await screen.findByRole('button', { name: /Abrir el diario/ })).toBeInTheDocument();
  });

  it('writing a new entry still works, with the key it always had', async () => {
    useFastServices();
    arrive({ newEntryGameId: 'game-elden-ring' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Elden Ring' })).toBeVisible();
    expect(screen.getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
  });
});

describe('JournalPage: the storage notice', () => {
  const notice =
    'No se pueden guardar los cambios en este navegador: se perderán al cerrar la página.';

  it('says nothing while changes are kept', async () => {
    useFastServices();
    renderApp(pages);
    await screen.findByRole('button', { name: /Abrir el diario/ });
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });

  it('warns, without blocking, when changes will not be kept', async () => {
    useFastServices();
    vi.spyOn(services.sandbox, 'getStatus').mockResolvedValue({ persistent: false });
    renderApp(pages);
    expect(await screen.findByText(notice)).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The book still works.
    await openBook();
    expect(pencil()).toBeInTheDocument();
  });

  it('asks again after saving, because a full storage only shows when writing', async () => {
    useFastServices();
    const status = vi
      .spyOn(services.sandbox, 'getStatus')
      .mockResolvedValueOnce({ persistent: true })
      .mockResolvedValue({ persistent: false });
    renderApp(pages);
    await openBook();
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    fireEvent.click(pencil());
    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'undertale' },
    });
    fireEvent.click(screen.getByRole('option', { name: /Undertale/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
      target: { value: 'completed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
    expect(await screen.findByText(notice)).toBeVisible();
    expect(status.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
