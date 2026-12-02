import { createRef } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DEFAULT_QUERY, type CollectionQuery } from '@/lib/collectionView';
import { CollectionFilters } from './CollectionFilters';

const GENRES = ['Acción', 'RPG'].map((name) => ({ value: name, label: name }));

function setup(props: Partial<React.ComponentProps<typeof CollectionFilters>> = {}) {
  const handlers = {
    onSearch: vi.fn(),
    onStatus: vi.fn(),
    onGenre: vi.fn(),
    onSort: vi.fn(),
    onClear: vi.fn(),
  };
  const query: CollectionQuery = props.query ?? DEFAULT_QUERY;
  const result = render(
    <CollectionFilters
      query={query}
      genres={GENRES}
      shown={19}
      total={19}
      activeFilters={0}
      isDefault
      searchRef={createRef<HTMLInputElement>()}
      {...handlers}
      {...props}
    />,
  );
  return { ...result, ...handlers };
}

const toggle = () =>
  screen.getByRole('button', { name: /^(Ver todos los filtros|Ocultar filtros)/ });
const searchBox = () => screen.getByRole('searchbox', { name: 'Buscar por título' });
const statusGroup = () => screen.queryByRole('group', { name: 'Estado' });

describe('CollectionFilters: the search', () => {
  it('is always in view, with a visible label, and reports what is typed', () => {
    const { onSearch } = setup();
    expect(screen.getByText('Buscar por título')).toBeVisible();
    fireEvent.change(searchBox(), { target: { value: 'zelda' } });
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('zelda');
  });

  it('shows the text it is given', () => {
    setup({ query: { ...DEFAULT_QUERY, q: 'hades' } });
    expect(searchBox()).toHaveValue('hades');
  });

  it('sits in a search region', () => {
    setup();
    expect(screen.getByRole('search')).toContainElement(searchBox());
  });
});

describe('CollectionFilters: the folding panel', () => {
  it('starts folded: the button offers to show the filters and its controls cannot be reached', () => {
    setup();
    expect(toggle()).toHaveTextContent('Ver todos los filtros');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(statusGroup()).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ordenar por' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Género' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('opens and folds again, changing the text of the button', () => {
    setup();
    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('Ocultar filtros');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(statusGroup()).toBeVisible();
    expect(screen.getByRole('group', { name: 'Ordenar por' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Género' })).toBeVisible();

    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('Ver todos los filtros');
    expect(statusGroup()).not.toBeInTheDocument();
  });

  it('points the button at the panel it opens', () => {
    setup();
    const panel = document.getElementById(toggle().getAttribute('aria-controls')!)!;
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('hidden');
    fireEvent.click(toggle());
    expect(panel).not.toHaveAttribute('hidden');
  });

  it('says how many filters are set while it is folded, and does not count the search', () => {
    setup({ activeFilters: 0, query: { ...DEFAULT_QUERY, q: 'hades' }, isDefault: false });
    expect(toggle()).toHaveTextContent('Ver todos los filtros');
    expect(toggle()).not.toHaveTextContent('(');
  });

  it('shows the number of filters set on the folded button', () => {
    // Folded: it starts open when a filter is set, so fold it first.
    setup({ activeFilters: 2, query: { ...DEFAULT_QUERY, status: 'playing', genre: 'RPG' } });
    fireEvent.click(toggle());
    expect(toggle()).toHaveTextContent('Ver todos los filtros (2)');
    expect(toggle()).toHaveAccessibleName(/Ver todos los filtros \(2\)/);
  });

  it('starts open when a filter is already set', () => {
    setup({ activeFilters: 1, query: { ...DEFAULT_QUERY, status: 'completed' }, isDefault: false });
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(statusGroup()).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Completado' })).toBeChecked();
  });

  it('starts folded when only the search is set', () => {
    setup({ query: { ...DEFAULT_QUERY, q: 'hades' }, isDefault: false });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('CollectionFilters: the controls of the panel', () => {
  const open = () => fireEvent.click(toggle());

  it('offers every state, "Todos" and "Sin entrada" among them', () => {
    setup();
    open();
    const names = within(statusGroup()!)
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')!.textContent);
    expect(names).toEqual([
      'Todos',
      'Jugando',
      'Completado',
      'Pendiente',
      'Abandonado',
      'En pausa',
      'Sin entrada',
    ]);
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
  });

  it('reports the chip that is pressed in the state', () => {
    const { onStatus } = setup();
    open();
    fireEvent.click(screen.getByRole('radio', { name: 'Sin entrada' }));
    expect(onStatus).toHaveBeenCalledExactlyOnceWith('none');
  });

  it('offers the five orders and reports the one that is chosen', () => {
    const { onSort } = setup();
    open();
    const group = screen.getByRole('group', { name: 'Ordenar por' });
    expect(within(group).getAllByRole('radio')).toHaveLength(5);
    expect(within(group).getByRole('radio', { name: 'Predeterminado' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Mejor valorados' }));
    expect(onSort).toHaveBeenCalledExactlyOnceWith('rating');
    for (const label of ['Título (A–Z)', 'Título (Z–A)', 'Más recientes']) {
      expect(within(group).getByRole('radio', { name: label })).toBeInTheDocument();
    }
  });

  it('lists "Todos los géneros" and the genres in a select, and reports the choice', () => {
    const { onGenre } = setup();
    open();
    const select = screen.getByRole('combobox', { name: 'Género' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Todos los géneros', 'Acción', 'RPG']);
    expect(select).toHaveValue('');
    fireEvent.change(select, { target: { value: 'RPG' } });
    expect(onGenre).toHaveBeenCalledExactlyOnceWith('RPG');
  });

  it('shows the genre that is set', () => {
    setup({ activeFilters: 1, query: { ...DEFAULT_QUERY, genre: 'Acción' }, isDefault: false });
    expect(screen.getByRole('combobox', { name: 'Género' })).toHaveValue('Acción');
  });

  it('disables the select when no game has a genre', () => {
    setup({ genres: [] });
    open();
    expect(screen.getByRole('combobox', { name: 'Género' })).toBeDisabled();
  });

  it('gives every control a name', () => {
    setup();
    open();
    expect(searchBox()).toHaveAccessibleName();
    expect(toggle()).toHaveAccessibleName();
    expect(statusGroup()).toHaveAccessibleName();
    expect(screen.getByRole('group', { name: 'Ordenar por' })).toHaveAccessibleName();
    expect(screen.getByRole('combobox', { name: 'Género' })).toHaveAccessibleName();
  });
});

describe('CollectionFilters: the count', () => {
  it('says how many games are shown, in a status region, folded or open', () => {
    setup({ shown: 4, total: 19 });
    expect(screen.getByRole('status')).toHaveTextContent('4 de 19 juegos');
    fireEvent.click(toggle());
    expect(screen.getByRole('status')).toHaveTextContent('4 de 19 juegos');
  });

  it('follows what it is given', () => {
    const { rerender } = setup({ shown: 4, total: 19 });
    rerender(
      <CollectionFilters
        query={DEFAULT_QUERY}
        genres={GENRES}
        shown={2}
        total={19}
        activeFilters={0}
        isDefault
        onSearch={() => {}}
        onStatus={() => {}}
        onGenre={() => {}}
        onSort={() => {}}
        onClear={() => {}}
        searchRef={createRef<HTMLInputElement>()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('2 de 19 juegos');
  });

  it('uses the singular when there is a single game in all', () => {
    setup({ shown: 1, total: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('1 de 1 juego');
    expect(screen.getByRole('status')).not.toHaveTextContent('juegos');
  });
});

describe('CollectionFilters: "Limpiar filtros"', () => {
  it('is not there when nothing is set', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });

  it('is there with only a search, and with the panel folded', () => {
    setup({ query: { ...DEFAULT_QUERY, q: 'hades' }, isDefault: false });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeVisible();
  });

  it('clears everything and leaves the focus in the search', () => {
    const { onClear } = setup({
      query: { ...DEFAULT_QUERY, status: 'playing' },
      activeFilters: 1,
      isDefault: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(searchBox()).toHaveFocus();
  });
});
