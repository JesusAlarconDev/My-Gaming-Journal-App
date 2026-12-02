import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { JournalPage } from '../journal/JournalPage';
import { CollectionPage } from './CollectionPage';

const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const ZELDA = 'The Legend of Zelda: Breath of the Wild';

/** The titles on screen, in order. The cards come with the search box, so `loaded()` is enough to wait. */
const titles = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
const loaded = () => screen.findByRole('searchbox', { name: 'Buscar por título' });
const count = () => screen.getByRole('status').textContent;
const toggle = () =>
  screen.getByRole('button', { name: /^(Ver todos los filtros|Ocultar filtros)/ });
const openPanel = () => {
  if (toggle().getAttribute('aria-expanded') === 'false') fireEvent.click(toggle());
};
const type = (value: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por título' }), {
    target: { value },
  });
const chip = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const search = (router: { state: { location: { search: string } } }) =>
  new URLSearchParams(router.state.location.search);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Collection: search, filters and order', () => {
  it('shows every game at first, folded, with the count', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(19);
    expect(count()).toBe('19 de 19 juegos');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('narrows the cards as the title is typed, ignoring capitals and accents', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    type('ZELDA');
    expect(titles()).toEqual([ZELDA]);
    expect(count()).toBe('1 de 19 juegos');
    expect(search(router).get('q')).toBe('ZELDA');

    // Capitals, the accent and the spaces around do not matter.
    type('  JÓURNEY ');
    expect(titles()).toEqual(['Journey']);
    type('jurney');
    expect(titles()).toEqual([]);
  });

  it('filters by state with the chips', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Completado');
    expect(titles()).toEqual([ZELDA, 'Hades']);
    expect(count()).toBe('2 de 19 juegos');
    expect(search(router).get('status')).toBe('completed');

    chip('En pausa');
    expect(titles()).toEqual(['Celeste']);
  });

  it('shows only the games without an entry with "Sin entrada"', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Sin entrada');
    const shown = titles();
    expect(shown).toHaveLength(13);
    expect(shown).not.toContain('Hades');
    expect(shown).toContain('Elden Ring');
    expect(screen.queryAllByRole('link', { name: /Ver en el diario/ })).toHaveLength(0);
  });

  it('filters by genre with the select, and the list holds each genre once', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    openPanel();
    const select = screen.getByRole('combobox', { name: 'Género' });
    const options = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options[0]).toBe('Todos los géneros');
    expect(options).toHaveLength(13);
    expect(new Set(options).size).toBe(13);

    fireEvent.change(select, { target: { value: 'Plataformas' } });
    expect(titles()).toEqual(['Celeste', 'Super Mario Odyssey']);
    expect(search(router).get('genre')).toBe('Plataformas');
  });

  it('combines the search, the state and the genre', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Completado');
    fireEvent.change(screen.getByRole('combobox', { name: 'Género' }), {
      target: { value: 'Acción' },
    });
    expect(titles()).toEqual(['Hades']);
    type('zelda');
    expect(titles()).toEqual([]);
  });

  it('orders by rating, best first and the unrated at the end', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Mejor valorados');
    const shown = titles();
    expect(shown.slice(0, 4)).toEqual(['Stardew Valley', ZELDA, 'Celeste', 'Hades']);
    // The rated ones come first; Hollow Knight and Disco Elysium have an entry but no rating.
    expect(shown.indexOf('Disco Elysium')).toBeGreaterThan(3);
    expect(shown).toHaveLength(19);
  });

  it('orders by the latest entry first, with the games without entry at the end', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Más recientes');
    const shown = titles();
    expect(shown.slice(0, 6)).toEqual([
      'Stardew Valley',
      ZELDA,
      'Hades',
      'Celeste',
      'Hollow Knight',
      'Disco Elysium',
    ]);
    expect(shown.slice(6)).toHaveLength(13);
  });

  it('orders by title, A to Z and Z to A', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Título (A–Z)');
    const asc = titles();
    expect(asc[0]).toBe('Animal Crossing: New Horizons');
    chip('Título (Z–A)');
    const desc = titles();
    expect(desc).toEqual([...asc].reverse());
  });
});

describe('Collection: nothing fits, and clearing', () => {
  it('says that no game fits and offers to clear, which also puts the focus in the search', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    type('zzzz');
    expect(await screen.findByText('Ningún juego coincide')).toBeInTheDocument();
    expect(count()).toBe('0 de 19 juegos');
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);

    const empty = screen.getByText('Ningún juego coincide').closest('div')!;
    fireEvent.click(within(empty).getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(19);
    expect(screen.getByRole('searchbox', { name: 'Buscar por título' })).toHaveValue('');
    expect(screen.getByRole('searchbox', { name: 'Buscar por título' })).toHaveFocus();
    expect(router.state.location.search).toBe('');
  });

  it('says that no game fits when the state has none, and with a combination with no result', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    openPanel();
    chip('Abandonado');
    fireEvent.change(screen.getByRole('combobox', { name: 'Género' }), {
      target: { value: 'Plataformas' },
    });
    expect(await screen.findByText('Ningún juego coincide')).toBeInTheDocument();
  });

  it('clears the search, the filters and the order from the button next to the count', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    type('a');
    openPanel();
    chip('Completado');
    chip('Mejor valorados');
    expect(router.state.location.search).not.toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(19);
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Predeterminado' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Buscar por título' })).toHaveFocus();
    expect(router.state.location.search).toBe('');
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });
});

describe('Collection: the address', () => {
  it('opens with the filters of the address and the panel open', async () => {
    useFastServices();
    renderApp(pages, '/collection?status=playing&sort=rating');
    await loaded();
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: 'Jugando' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Mejor valorados' })).toBeChecked();
    expect(titles()).toEqual(['Stardew Valley']);
  });

  it('opens with the search of the address and the panel folded', async () => {
    useFastServices();
    renderApp(pages, '/collection?q=hollow');
    const box = await loaded();
    expect(box).toHaveValue('hollow');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(titles()).toEqual(['Hollow Knight']);
  });

  it('ignores parameters it does not know and shows the whole collection', async () => {
    useFastServices();
    renderApp(pages, '/collection?status=foo&sort=bar&genre=inexistente');
    await loaded();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(19);
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(count()).toBe('19 de 19 juegos');
  });

  it('keeps the filters when the player goes to the journal and comes back', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    type('hades');
    openPanel();
    chip('Completado');
    expect(titles()).toEqual(['Hades']);

    fireEvent.click(screen.getByRole('link', { name: 'Ver en el diario la entrada de Hades' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Hades' })).toBeVisible();

    await act(async () => {
      await router.navigate(-1);
    });
    expect(await screen.findByRole('searchbox', { name: 'Buscar por título' })).toHaveValue(
      'hades',
    );
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: 'Completado' })).toBeChecked();
    expect(titles()).toEqual(['Hades']);
  });

  it('goes back out of the Collection in one step, not letter by letter', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/');
    await router.navigate('/collection');
    await loaded();
    type('h');
    type('ha');
    type('had');
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});

describe('Collection: after writing in the journal', () => {
  it('shows the new entry in the cards, the count and the filters', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/journal');
    fireEvent.click(await screen.findByRole('button', { name: /Abrir el diario/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Nueva entrada' }));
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

    await router.navigate('/collection?status=completed&genre=Puzles');
    await loaded();
    expect(titles()).toEqual(['Portal 2']);
    expect(count()).toBe('1 de 19 juegos');

    openPanel();
    expect(screen.getByRole('radio', { name: 'Completado' })).toBeChecked();
    const link = screen.getByRole('link', { name: 'Ver en el diario la entrada de Portal 2' });
    expect(link).toBeInTheDocument();
  });
});

describe('Collection: with no games', () => {
  it('shows the empty state and no search or filters', async () => {
    useFastServices();
    vi.spyOn(services.games, 'listGames').mockResolvedValue([]);
    renderApp(pages, '/collection');
    expect(await screen.findByText('Tu colección está vacía')).toBeInTheDocument();
    // The catalogue search stays; the one of the player's own games has nothing to search.
    expect(screen.queryByRole('searchbox', { name: 'Buscar por título' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /filtros/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
