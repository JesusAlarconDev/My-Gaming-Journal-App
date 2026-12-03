import { fireEvent, screen, waitFor } from '@testing-library/react';
import { routes } from '@/app/routes';
import { useFastServices } from '@/test/fastServices';
import { renderRoutes } from '@/test/renderRoutes';

const open = (address: string) => renderRoutes(routes, { initialEntries: [address] });
const h1 = (name: string) => screen.findByRole('heading', { level: 1, name });
const addButton = () => screen.findByRole('button', { name: 'Añadir a mi colección' });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Catalogue game page (012 CA 13, CA 14)', () => {
  it('shows the game, with the navigation on the Collection and the way back to the search', async () => {
    useFastServices();
    open('/collection/catalog/104?catalog=hollow&sort=rating');
    expect(await h1('Hollow Knight: Silksong')).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await waitFor(() => expect(document.title).toBe('Hollow Knight: Silksong · Game Journal'));
    expect(screen.getByText('Explore a haunted kingdom.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Volver a la Colección' })).toHaveAttribute(
      'href',
      '/collection?sort=rating&catalog=hollow',
    );
    for (const link of screen.getAllByRole('link', { name: 'Mi colección' })) {
      expect(link).toHaveAttribute('aria-current', 'page');
    }
    expect(screen.getByRole('link', { name: 'Hollow Knight' })).toHaveAttribute(
      'href',
      '/collection/catalog/101?sort=rating&catalog=hollow',
    );
    await screen.findByText('Hola, Alex');
  });

  it('adds the game and goes on to its page in the collection, replacing this one', async () => {
    useFastServices();
    const { router } = open('/collection/catalog/104?catalog=hollow');
    fireEvent.click(await addButton());
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/collection\/game-igdb/));
    expect(router.state.location.search).toBe('?catalog=hollow');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await screen.findByRole('link', { name: 'Escribir entrada' })).toBeVisible();
    await screen.findByText('Hola, Alex');
  });

  it('goes straight to the collection’s page for a game already there', async () => {
    useFastServices();
    const { router } = open('/collection/catalog/101');
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection/game-hollow'));
    expect(await h1('Hollow Knight')).toBeVisible();
    await screen.findByText('Hola, Alex');
  });

  it.each(['999', 'abc'])('says the game %s was not found', async (id) => {
    useFastServices();
    open(`/collection/catalog/${id}`);
    expect(await h1('Juego no encontrado')).toBeVisible();
    await screen.findByText('Hola, Alex');
  });

  it('says when the catalogue does not answer, and tries again', async () => {
    const { fast } = useFastServices();
    fast.failCatalog(true);
    open('/collection/catalog/104');
    expect(await screen.findByRole('alert')).toHaveTextContent('El catálogo de juegos no responde');
    fast.failCatalog(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await h1('Hollow Knight: Silksong')).toBeVisible();
    await screen.findByText('Hola, Alex');
  });

  it('says when the game could not be added', async () => {
    const { fast } = useFastServices();
    open('/collection/catalog/104');
    const button = await addButton();
    fast.failCatalog(true);
    fireEvent.click(button);
    expect(await screen.findByText(/El catálogo de juegos no responde/)).toBeVisible();
    await screen.findByText('Hola, Alex');
  });
});

describe('Page of a catalogue game of the collection (012 CA 19)', () => {
  it('shows the copy kept, with its entry action and removal', async () => {
    useFastServices();
    open('/collection/game-hollow');
    expect(await h1('Hollow Knight')).toBeVisible();
    expect(screen.getByRole('link', { name: /Steam/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Quitar de mi colección' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Escribir entrada|Ver en el diario/ })).toBeVisible();
    await screen.findByText('Hola, Alex');
  });
});
