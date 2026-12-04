import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { GameStatus, Rating } from '@game-journal/contracts';
import type { CollectionItem } from '@/lib/library';
import { renderRoutes } from '@/test/renderRoutes';
import { useCollectionView } from './useCollectionView';

function item(
  title: string,
  genres: string[],
  status?: GameStatus,
  rating?: Rating,
): CollectionItem {
  const id = `g-${title}`;
  return {
    game: { id, title, source: 'custom', platforms: [], genres: genres.map((name) => ({ name })) },
    entry: status
      ? {
          id: `e-${id}`,
          userId: 'u',
          gameId: id,
          status,
          rating,
          loggedAt: '2026-01-01T00:00:00.000Z',
          captures: [],
        }
      : undefined,
  };
}

const collection = [
  item('Hades', ['Acción', 'Roguelike'], 'completed', 5),
  item('Hades II', ['Acción'], 'playing', 4),
  item('Celeste', ['Plataformas'], 'completed', 5),
  item('Skyrim', ['RPG']),
];

function View() {
  const view = useCollectionView(collection);
  return (
    <>
      <input
        aria-label="Buscar"
        value={view.query.q}
        onChange={(event) => view.setSearch(event.target.value)}
      />
      <button onClick={() => view.setStatus('completed')}>completados</button>
      <button onClick={() => view.setStatus('none')}>sin entrada</button>
      <button onClick={() => view.setGenre('Acción')}>acción</button>
      <button onClick={() => view.setSort('title-desc')}>Z-A</button>
      <button onClick={view.clear}>limpiar</button>
      <ul aria-label="resultados">
        {view.results.map(({ game }) => (
          <li key={game.id}>{game.title}</li>
        ))}
      </ul>
      <p data-testid="info">
        {view.activeFilters}|{view.isDefault ? 'default' : 'changed'}|{view.total}|
        {view.genres.map((genre) => genre.label).join(',')}
      </p>
    </>
  );
}

function setup(entry = '/collection') {
  return renderRoutes([{ path: '*', element: <View /> }], {
    initialEntries: ['/start', entry],
    initialIndex: 1,
  });
}

const shown = () => screen.getAllByRole('listitem').map((li) => li.textContent);
const search = () => screen.getByRole('textbox', { name: 'Buscar' }) as HTMLInputElement;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const info = () => screen.getByTestId('info').textContent;

describe('useCollectionView', () => {
  it('starts with everything, in the order of the collection, and nothing in the address', () => {
    const { router } = setup();
    expect(shown()).toEqual(['Hades', 'Hades II', 'Celeste', 'Skyrim']);
    expect(info()).toBe('0|default|4|Acción,Plataformas,Roguelike,RPG');
    expect(router.state.location.search).toBe('');
  });

  it('writes each change to the address, without what is at its default', async () => {
    const { router } = setup();
    fireEvent.change(search(), { target: { value: 'hades' } });
    expect(router.state.location.search).toBe('?q=hades');
    expect(shown()).toEqual(['Hades', 'Hades II']);

    click('completados');
    expect(new URLSearchParams(router.state.location.search).get('status')).toBe('completed');
    expect(shown()).toEqual(['Hades']);

    click('Z-A');
    click('acción');
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('q')).toBe('hades');
    expect(params.get('genre')).toBe('Acción');
    expect(params.get('sort')).toBe('title-desc');
    expect(info()).toBe('3|changed|4|Acción,Plataformas,Roguelike,RPG');
  });

  it('does not lose a letter when typing quickly', () => {
    const { router } = setup();
    for (const typed of ['h', 'ha', 'had', 'hade', 'hades', 'hades ', 'hades i']) {
      fireEvent.change(search(), { target: { value: typed } });
      expect(search().value).toBe(typed);
    }
    expect(search().value).toBe('hades i');
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('hades i');
    expect(shown()).toEqual(['Hades II']);
  });

  it('reads the filters out of the address when it opens', () => {
    setup('/collection?q=hades&status=completed&sort=title-desc');
    expect(search().value).toBe('hades');
    expect(shown()).toEqual(['Hades']);
    expect(info()).toMatch(/^2\|changed\|/);
  });

  it('ignores what it does not know', () => {
    setup('/collection?status=foo&sort=bar&genre=inexistente');
    expect(shown()).toHaveLength(4);
    expect(info()).toMatch(/^0\|default\|/);
  });

  it('copies a change of the address that did not come from typing into the box', async () => {
    const { router } = setup();
    fireEvent.change(search(), { target: { value: 'sky' } });
    expect(shown()).toEqual(['Skyrim']);

    await act(async () => {
      await router.navigate('/collection?q=celeste');
    });
    await waitFor(() => expect(search().value).toBe('celeste'));
    expect(shown()).toEqual(['Celeste']);

    await act(async () => {
      await router.navigate('/collection');
    });
    await waitFor(() => expect(search().value).toBe(''));
    expect(shown()).toHaveLength(4);
  });

  it('clears the search, the filters and the order', () => {
    const { router } = setup();
    fireEvent.change(search(), { target: { value: 'hades' } });
    click('sin entrada');
    click('Z-A');
    click('limpiar');
    expect(search().value).toBe('');
    expect(shown()).toEqual(['Hades', 'Hades II', 'Celeste', 'Skyrim']);
    expect(router.state.location.search).toBe('');
    expect(info()).toMatch(/^0\|default\|/);
  });

  it('keeps the other parameters of the address', () => {
    const { router } = setup('/collection?foo=1&status=completed');
    click('Z-A');
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('foo')).toBe('1');
    expect(params.get('status')).toBe('completed');
    expect(params.get('sort')).toBe('title-desc');
    click('limpiar');
    expect(router.state.location.search).toBe('?foo=1');
  });

  it('replaces the entry of the history instead of adding one for each change', async () => {
    const { router } = setup();
    fireEvent.change(search(), { target: { value: 'h' } });
    fireEvent.change(search(), { target: { value: 'ha' } });
    click('completados');
    click('acción');
    expect(router.state.historyAction).toBe('REPLACE');

    await act(async () => {
      await router.navigate(-1);
    });
    // One step back leaves the Collection, not the previous letter.
    await waitFor(() => expect(router.state.location.pathname).toBe('/start'));
  });
});
