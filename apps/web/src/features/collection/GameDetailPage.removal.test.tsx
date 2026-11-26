import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '@/app/routes';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';

async function openAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByText('Hola, Alex');
  return router;
}

const removeButton = () => screen.findByRole('button', { name: 'Eliminar juego' });
const dialog = () => screen.queryByRole('dialog');
/** The button of the question, not the one of the page (the page is inert while it is open). */
const confirm = () =>
  screen.getAllByRole('button', { name: 'Eliminar juego', hidden: true }).at(-1)!;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Game page: remove the game', () => {
  it('is an icon at the top right, named for screen readers and with a tooltip, before the title', async () => {
    useFastServices();
    await openAt('/collection/game-hades');
    const button = await removeButton();
    expect(button).toHaveAttribute('title', 'Eliminar juego');
    expect(button).not.toHaveTextContent(/\S/);
    const back = screen.getByRole('link', { name: 'Volver a la Colección' });
    // Same row as the way back, ahead of the title, the data and the main action.
    expect(button.parentElement).toBe(back.parentElement);
    const title = screen.getByRole('heading', { level: 1, name: 'Hades' });
    expect(button.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ['game-hades', /también se eliminará su entrada del diario/, /juego de ejemplo/],
    ['game-elden-ring', /El juego se quitará de tu colección\. Podrás/, /juego de ejemplo/],
  ])('asks with the same words as the menu of the card (%s)', async (id, text, sample) => {
    useFastServices();
    await openAt(`/collection/${id}`);
    fireEvent.click(await removeButton());
    const question = await screen.findByRole('dialog');
    expect(question).toHaveAccessibleName(/^¿Eliminar .+ de tu colección\?$/);
    expect(question).toHaveTextContent(text);
    expect(question).toHaveTextContent(sample);
  });

  it('does not hint at sample data for a game of the player', async () => {
    const { fast } = useFastServices();
    const game = await fast.games.createGame('Mi juego propio');
    await openAt(`/collection/${game.id}`);
    fireEvent.click(await removeButton());
    expect(await screen.findByRole('dialog')).not.toHaveTextContent(/juego de ejemplo/);
  });

  it('removes nothing when the player cancels, and the focus goes back to the button', async () => {
    useFastServices();
    const spy = vi.spyOn(services.games, 'deleteGame');
    await openAt('/collection/game-hades');
    const button = await removeButton();
    button.focus();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Hades' })).toBeInTheDocument();
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('removes the game and goes to the Collection with the query it came with', async () => {
    useFastServices();
    const spy = vi.spyOn(services.games, 'deleteGame');
    const router = await openAt('/collection/game-hades?q=had&utm=1');
    fireEvent.click(await removeButton());
    await screen.findByRole('dialog');
    fireEvent.click(confirm());

    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    expect(spy).toHaveBeenCalledWith('game-hades');
    expect(router.state.location.search).toBe('?q=had');
    expect(await screen.findByRole('searchbox', { name: 'Buscar por título' })).toHaveValue('had');
  });

  it('stays on the page and says so when the removal fails', async () => {
    useFastServices();
    vi.spyOn(services.games, 'deleteGame').mockRejectedValue(new Error('boom'));
    const router = await openAt('/collection/game-hades');
    fireEvent.click(await removeButton());
    await screen.findByRole('dialog');
    fireEvent.click(confirm());

    expect(
      await screen.findByText('No se pudo eliminar el juego. Inténtalo de nuevo.'),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/collection/game-hades');
    expect(dialog()).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Hades' })).toBeInTheDocument();
  });
});

const undo = () => screen.getByRole('button', { name: 'Deshacer' });

/** Removes a game from its own page, and waits for the Collection. */
async function removeFromItsPage(router: Awaited<ReturnType<typeof openAt>>) {
  fireEvent.click(await removeButton());
  await screen.findByRole('dialog');
  fireEvent.click(confirm());
  await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
  await screen.findByRole('searchbox', { name: 'Buscar por título' });
}

describe('Game page: "Deshacer" in the Collection', () => {
  it('offers it in the Collection, where the game is gone', async () => {
    useFastServices();
    const router = await openAt('/collection/game-hades');
    await removeFromItsPage(router);
    expect(screen.queryByRole('heading', { level: 3, name: 'Hades' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(18);
    expect(
      await screen.findByText('«Hades» eliminado de tu colección, con su entrada'),
    ).toBeVisible();
    expect(undo()).toBeVisible();
    // Only once: the history no longer carries it.
    expect(router.state.location.state).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Deshacer' })).toHaveLength(1);
  });

  it('says there was no entry when there was none', async () => {
    useFastServices();
    const router = await openAt('/collection/game-elden-ring');
    await removeFromItsPage(router);
    expect(await screen.findByText('«Elden Ring» eliminado de tu colección')).toBeVisible();
  });

  it('brings back the game and its entry, announces it and puts the focus on its card', async () => {
    const { fast } = useFastServices();
    const router = await openAt('/collection/game-hades');
    await removeFromItsPage(router);
    fireEvent.click(undo());

    const card = (await screen.findByRole('heading', { level: 3, name: 'Hades' })).closest(
      'article',
    )!;
    expect(
      await screen.findByText('«Hades» restaurado en tu colección, con su entrada'),
    ).toBeInTheDocument();
    expect(await fast.games.getGame('game-hades')).toBeDefined();
    expect((await fast.journal.listEntries()).some((entry) => entry.gameId === 'game-hades')).toBe(
      true,
    );
    await waitFor(() =>
      expect(within(card).getByRole('link', { name: /Ver en el diario/ })).toHaveFocus(),
    );
  });

  it('keeps the notice when the Collection is left empty', async () => {
    const { fast } = useFastServices();
    for (const game of await fast.games.listGames()) {
      if (game.id !== 'game-hades') await fast.games.deleteGame(game.id);
    }
    const router = await openAt('/collection/game-hades');
    fireEvent.click(await removeButton());
    await screen.findByRole('dialog');
    fireEvent.click(confirm());
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));

    expect(await screen.findByText('Tu colección está vacía')).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Deshacer' })).toBeVisible();
  });

  it('does not offer it again after a reload of the Collection or coming back to it', async () => {
    useFastServices();
    const router = await openAt('/collection/game-hades');
    await removeFromItsPage(router);
    await router.navigate('/collection/game-hades');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Juego no encontrado' }),
    ).toBeVisible();
    await router.navigate('/collection');
    await screen.findByRole('searchbox', { name: 'Buscar por título' });
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull();
  });

  it('keeps the query of the page it came from', async () => {
    useFastServices();
    const router = await openAt('/collection/game-hades?status=completed&sort=rating');
    fireEvent.click(await removeButton());
    await screen.findByRole('dialog');
    fireEvent.click(confirm());
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    expect(router.state.location.search).toBe('?status=completed&sort=rating');
    expect(await screen.findByRole('button', { name: 'Deshacer' })).toBeVisible();
  });
});
