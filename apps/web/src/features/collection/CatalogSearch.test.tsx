import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { ServiceError } from '@/services/errors';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { JournalPage } from '../journal/JournalPage';
import { CollectionPage } from './CollectionPage';

const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const box = () => screen.getByRole('searchbox', { name: 'Buscar en el catálogo' });
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
const results = () => within(screen.getByRole('list', { name: 'Resultados del catálogo' }));
const addButton = (title: string) =>
  results().getByRole('button', { name: `Añadir a mi colección: ${title}` });
const inCollection = (title: string) =>
  results().findByRole('link', { name: `En tu colección: ver ${title}` });

async function open(address = '/collection') {
  const app = renderApp(pages, address);
  await screen.findByRole('heading', { level: 2, name: 'Mis juegos' });
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Collection: searching the catalogue (012 CA 7, CA 9, CA 14)', () => {
  it('shows the results, announced, saying which are in the collection', async () => {
    useFastServices();
    const { router } = await open();
    type('hollow');
    expect(await screen.findByText('2 resultados en el catálogo')).toBeVisible();

    expect(await inCollection('Hollow Knight')).toHaveAttribute(
      'href',
      '/collection/game-hollow?catalog=hollow',
    );
    expect(addButton('Hollow Knight: Silksong')).toHaveTextContent('Añadir a mi colección');
    expect(results().getByRole('link', { name: 'Hollow Knight: Silksong' })).toHaveAttribute(
      'href',
      '/collection/catalog/104?catalog=hollow',
    );
    expect(results().getByText('2025 · PC')).toBeVisible();
    expect(router.state.location.search).toBe('?catalog=hollow');
    // The player's own games are all still there: this search does not filter them.
    expect(screen.getByText('19 de 19 juegos')).toBeVisible();
  });

  it('lists the latest release first (CA 7)', async () => {
    useFastServices();
    await open();
    type('hollow');
    await screen.findByText('2 resultados en el catálogo');
    // The catalogue answers by likeness: Hollow Knight (2017) before Silksong (2025).
    const titles = results()
      .getAllByRole('listitem')
      .map((item) => item.querySelector('h3')?.textContent);
    expect(titles).toEqual(['Hollow Knight: Silksong', 'Hollow Knight']);
  });

  it('finds the same results when coming back to the address', async () => {
    useFastServices();
    await open('/collection?catalog=doom&sort=rating');
    expect(box()).toHaveValue('doom');
    expect(await screen.findByText('2 resultados en el catálogo')).toBeVisible();
    // The games' pages carry both searches back.
    expect(screen.getAllByRole('link', { name: 'Hades' })[0]).toHaveAttribute(
      'href',
      '/collection/game-hades?sort=rating&catalog=doom',
    );
  });

  it('says when there is nothing', async () => {
    useFastServices();
    await open();
    type('zzzz');
    expect(await screen.findByText('Sin resultados para «zzzz».')).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Resultados del catálogo' })).not.toBeInTheDocument();
  });

  it('says when the catalogue does not answer, keeps the collection and tries again', async () => {
    const { fast } = useFastServices();
    fast.failCatalog(true);
    await open();
    type('doom');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El catálogo de juegos no responde ahora mismo.',
    );
    expect(screen.getByText('19 de 19 juegos')).toBeVisible();

    fast.failCatalog(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('2 resultados en el catálogo')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains the limit of searches', async () => {
    useFastServices();
    vi.spyOn(services.catalog, 'search').mockRejectedValue(
      new ServiceError('rate_limited', 'slow down'),
    );
    await open();
    type('doom');
    expect(await screen.findByRole('alert')).toHaveTextContent('Espera un minuto.');
  });
});

describe('Collection: adding from the results (012 CA 10, CA 11)', () => {
  it('adds the game without an entry and moves the focus to what replaces the button', async () => {
    useFastServices();
    await open('/collection?catalog=hollow');
    await screen.findByText('2 resultados en el catálogo');
    addButton('Hollow Knight: Silksong').focus();
    fireEvent.click(addButton('Hollow Knight: Silksong'));

    const link = await inCollection('Hollow Knight: Silksong');
    await waitFor(() => expect(link).toHaveFocus());
    expect(screen.getByText('«Hollow Knight: Silksong» añadido a tu colección')).toBeVisible();
    expect(screen.getByText('20 de 20 juegos')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Escribir entrada de Hollow Knight: Silksong' }),
    ).toBeVisible();
  });

  it('shows it in the collection when it was added meanwhile, without a second copy', async () => {
    const { fast } = useFastServices();
    await open('/collection?catalog=hollow');
    await screen.findByText('2 resultados en el catálogo');
    await fast.games.addFromCatalog(104);
    fireEvent.click(addButton('Hollow Knight: Silksong'));
    expect(await inCollection('Hollow Knight: Silksong')).toBeVisible();
    expect(screen.getByText('20 de 20 juegos')).toBeVisible();
  });

  it('says when it could not be added and leaves the button', async () => {
    const { fast } = useFastServices();
    await open('/collection?catalog=hollow');
    await screen.findByText('2 resultados en el catálogo');
    fast.failCatalog(true);
    fireEvent.click(addButton('Hollow Knight: Silksong'));
    expect(
      await screen.findByText(/El catálogo de juegos no responde ahora mismo\./),
    ).toBeVisible();
    expect(addButton('Hollow Knight: Silksong')).toBeVisible();
  });

  it('offers to add it again after it is removed from the collection (CA 20)', async () => {
    useFastServices();
    await open('/collection?catalog=hollow');
    await screen.findByText('2 resultados en el catálogo');
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de Hollow Knight' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Quitar de mi colección' }));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Quitar de mi colección', hidden: true }).at(-1)!,
    );
    await waitFor(() => expect(addButton('Hollow Knight')).toBeVisible());
  });
});

describe('Collection: empty (012 CA 21)', () => {
  it('invites to search and takes the focus to the catalogue search', async () => {
    useFastServices();
    vi.spyOn(services.games, 'listGames').mockResolvedValue([]);
    vi.spyOn(services.journal, 'listEntries').mockResolvedValue([]);
    await open();
    expect(screen.getByText('Busca un juego en el catálogo para empezar.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Buscar un juego' }));
    expect(box()).toHaveFocus();
  });
});
