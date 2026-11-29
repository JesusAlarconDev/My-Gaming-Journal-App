import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '@/app/routes';
import { SessionProvider } from '@/app/SessionProvider';
import { SIGNED_IN } from '@/test/renderRoutes';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';

/** The whole app at an address, as the player would open it. */
async function openAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <SessionProvider initial={SIGNED_IN}>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  await screen.findByText('Hola, Alex');
  return router;
}

const h1 = () => screen.getByRole('heading', { level: 1 });
const factOf = (label: string) => screen.getByText(label).closest('div')!;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Game page: states', () => {
  it('shows a single h1 while it loads', async () => {
    useFastServices();
    const router = createMemoryRouter(routes, { initialEntries: ['/collection/game-hades'] });
    render(
      <SessionProvider initial={SIGNED_IN}>
        <RouterProvider router={router} />
      </SessionProvider>,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(h1()).toHaveTextContent('Ficha del juego');
    await screen.findByRole('heading', { level: 1, name: 'Hades' });
    await screen.findByText('Hola, Alex');
  });

  it('shows the error with an h1 when the service fails', async () => {
    useFastServices();
    vi.spyOn(services.games, 'listGames').mockRejectedValue(new Error('boom'));
    await openAt('/collection/game-hades');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(h1()).toHaveTextContent('Ficha del juego');
  });

  it('says the game was not found, with the way back and its query', async () => {
    useFastServices();
    await openAt('/collection/game-nope?status=playing&sort=rating&utm=1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Juego no encontrado' })).toBe(
      h1(),
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Volver a la Colección' })).toHaveAttribute(
      'href',
      '/collection?status=playing&sort=rating',
    );
    expect(document.title).toBe('Juego no encontrado · Game Journal');
  });
});

describe('Game page: the data of the game', () => {
  it('shows everything a sample game has, and the tab is named after it', async () => {
    useFastServices();
    await openAt('/collection/game-stardew');
    expect(await screen.findByRole('heading', { level: 1, name: 'Stardew Valley' })).toBe(h1());
    expect(document.title).toBe('Stardew Valley · Game Journal');
    expect(screen.getByRole('img', { name: 'Portada de Stardew Valley' })).toBeInTheDocument();

    expect(factOf('Desarrollador')).toHaveTextContent('ConcernedApe');
    expect(factOf('Año de lanzamiento')).toHaveTextContent('2016');
    const genres = within(factOf('Géneros')).getAllByRole('listitem');
    expect(genres.map((item) => item.textContent)).toEqual(['Simulación', 'RPG']);
    const platforms = within(factOf('Plataformas')).getAllByRole('listitem');
    expect(platforms.map((item) => item.textContent)).toEqual(['PC', 'Switch']);
    expect(factOf('Descripción')).toHaveTextContent(/Hereda una granja/);
    expect(screen.queryByText('No especificado')).toBeNull();
  });

  it('says "No especificado" for every piece a game of the player does not have', async () => {
    const { fast } = useFastServices();
    const game = await fast.games.createGame('Mi juego propio');
    await openAt(`/collection/${game.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi juego propio' })).toBe(h1());
    expect(screen.getAllByText('No especificado')).toHaveLength(5);
    for (const label of [
      'Desarrollador',
      'Año de lanzamiento',
      'Géneros',
      'Plataformas',
      'Descripción',
    ]) {
      expect(factOf(label)).toHaveTextContent('No especificado');
    }
    // No image: the generated cover is decorative.
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('goes back to the Collection with the search, the filters and the order it came with', async () => {
    useFastServices();
    const router = await openAt('/collection/game-hades?q=had&status=completed&utm=1');
    const back = await screen.findByRole('link', { name: 'Volver a la Colección' });
    expect(back).toHaveAttribute('href', '/collection?q=had&status=completed');
    fireEvent.click(back);
    expect(router.state.location.pathname).toBe('/collection');
    expect(router.state.location.search).toBe('?q=had&status=completed');
    expect(await screen.findByRole('searchbox', { name: 'Buscar por título' })).toHaveValue('had');
  });

  it('goes back to the plain Collection when it came without a query', async () => {
    useFastServices();
    await openAt('/collection/game-hades');
    expect(await screen.findByRole('link', { name: 'Volver a la Colección' })).toHaveAttribute(
      'href',
      '/collection',
    );
  });
});

describe('Game page: the entry', () => {
  it('goes to the entry of a game that has one, and shows nothing else of it', async () => {
    useFastServices();
    const router = await openAt('/collection/game-hades');
    const link = await screen.findByRole('link', { name: 'Ver en el diario' });
    expect(screen.queryByRole('link', { name: 'Escribir entrada' })).toBeNull();
    // The entry of Hades is "Completado" with four stars: none of it is on this page.
    expect(screen.queryByText('Completado')).toBeNull();
    expect(screen.queryByRole('img', { name: /estrellas/ })).toBeNull();

    fireEvent.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
    const heading = await screen.findByRole('heading', { level: 2, name: 'Hades' });
    expect(heading).toBeVisible();
    expect(screen.queryByText('Nueva entrada · Página 1 de 2')).not.toBeInTheDocument();
  });

  it('writes the entry of a game that has none, with the game already chosen', async () => {
    useFastServices();
    const router = await openAt('/collection/game-elden-ring');
    expect(screen.queryByRole('link', { name: 'Ver en el diario' })).toBeNull();
    fireEvent.click(await screen.findByRole('link', { name: 'Escribir entrada' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Elden Ring' })).toBeVisible();
    expect(screen.getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
  });
});

describe('Game page: the section of the navigation', () => {
  it('keeps "Mi colección" as the current section, in both navigations', async () => {
    useFastServices();
    await openAt('/collection/game-hades');
    await screen.findByRole('heading', { level: 1, name: 'Hades' });
    for (const nav of screen.getAllByRole('navigation', { name: 'Navegación principal' })) {
      const current = within(nav)
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page');
      expect(current.map((link) => link.textContent)).toEqual(['Mi colección']);
    }
  });
});
