import { fireEvent, render, screen, within } from '@testing-library/react';
import { IndexSpread } from './IndexSpread';
import { makeItem } from './testItems';

const items = (count: number) =>
  Array.from({ length: count }, (_, n) =>
    makeItem(
      { id: `e${n + 1}`, gameId: `g${n + 1}` },
      { id: `g${n + 1}`, title: `Juego ${n + 1}` },
    ),
  );

const noop = () => {};

describe('IndexSpread', () => {
  it('lists the games in the order it gets them, each one a button', () => {
    render(
      <IndexSpread items={items(3)} page={0} layout="single" onOpen={noop} onNewEntry={noop} />,
    );
    const list = screen.getByRole('list', { name: 'Juegos del diario' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Juego 1', 'Juego 2', 'Juego 3']);
  });

  it('opens the entry of a game at its place in the book', () => {
    const onOpen = vi.fn();
    render(
      <IndexSpread items={items(9)} page={1} layout="single" onOpen={onOpen} onNewEntry={noop} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Juego 9' }));
    expect(onOpen).toHaveBeenCalledWith(8);
  });

  it('shows 7 games on a page and the rest on the next ones', () => {
    render(
      <IndexSpread items={items(9)} page={1} layout="single" onOpen={noop} onNewEntry={noop} />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Índice· página 2 de 2');
  });

  it('shows two pages of the index in a spread, each with its title', () => {
    render(
      <IndexSpread items={items(9)} page={0} layout="spread" onOpen={noop} onNewEntry={noop} />,
    );
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
  });

  it('leaves the facing page blank in a spread when the index fits on one page', () => {
    render(
      <IndexSpread items={items(3)} page={0} layout="spread" onOpen={noop} onNewEntry={noop} />,
    );
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Índice$/);
  });

  it('offers a new entry on the first page only', () => {
    const onNewEntry = vi.fn();
    const { rerender } = render(
      <IndexSpread
        items={items(9)}
        page={0}
        layout="single"
        onOpen={noop}
        onNewEntry={onNewEntry}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nueva entrada' }));
    expect(onNewEntry).toHaveBeenCalled();

    rerender(
      <IndexSpread
        items={items(9)}
        page={1}
        layout="single"
        onOpen={noop}
        onNewEntry={onNewEntry}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Nueva entrada' })).not.toBeInTheDocument();
  });

  it('says the journal is empty and still offers a new entry', () => {
    render(<IndexSpread items={[]} page={0} layout="single" onOpen={noop} onNewEntry={noop} />);
    expect(screen.getByText('Aún no hay entradas. Empieza la primera.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nueva entrada' })).toBeInTheDocument();
  });

  it('puts what it is given at the end of each row and under the first title', () => {
    render(
      <IndexSpread
        items={items(2)}
        page={0}
        layout="single"
        onOpen={noop}
        onNewEntry={noop}
        renderRowEnd={(item) => <span>fin {item.game.title}</span>}
        firstPageExtra={<p>Marcapáginas: 0 de 8</p>}
      />,
    );
    expect(screen.getByText('fin Juego 2')).toBeInTheDocument();
    expect(screen.getByText('Marcapáginas: 0 de 8')).toBeInTheDocument();
  });
});
