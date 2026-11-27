import { fireEvent, screen, within } from '@testing-library/react';
import { allowMotion } from '@/test/motion';
import { render } from '@/test/render';
import { JournalBook } from './JournalBook';
import { COMPLETE_ENTRY, makeItem } from './testItems';

// From the oldest entry to the newest, as the journal page hands them over.
const items = [
  makeItem({ ...COMPLETE_ENTRY, id: 'e1', gameId: 'g1' }, { id: 'g1', title: 'Hades' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e2', gameId: 'g2' }, { id: 'g2', title: 'Celeste' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e3', gameId: 'g3' }, { id: 'g3', title: 'Hollow Knight' }),
];

const cover = () => screen.getByRole('button', { name: /Abrir el diario/ });
const next = () => screen.getByRole('button', { name: /siguiente$/ });
const previous = () => screen.getByRole('button', { name: /anterior$/ });
const heading = () => screen.getByRole('heading', { level: 2 });
const index = () => screen.getByRole('list', { name: 'Juegos del diario' });
const row = (title: string) => within(index()).getByRole('button', { name: title });
const live = () => document.querySelector('p[aria-live="polite"]')!;
const turnLayer = (container: HTMLElement) =>
  container.querySelector('.book-turn:not(.book-turn--cover)');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('JournalBook index', () => {
  it('is where the book opens, with the games in the order of the book', () => {
    render(<JournalBook items={items} layout="spread" />);
    fireEvent.click(cover());
    expect(heading()).toHaveTextContent('Índice');
    expect(
      within(index())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Hades', 'Celeste', 'Hollow Knight']);
    expect(screen.getByRole('group', { name: 'Índice' })).toHaveFocus();
  });

  it('comes before the first entry: next leads to it and previous comes back', () => {
    render(<JournalBook items={items} layout="single" />);
    fireEvent.click(cover());
    fireEvent.click(next());
    expect(screen.getByRole('region', { name: 'Primera página de Hades' })).toBeInTheDocument();
    fireEvent.click(previous());
    expect(heading()).toHaveTextContent('Índice');
  });

  it('turns to the first entry and back with the arrow keys', () => {
    render(<JournalBook items={items} layout="spread" />);
    fireEvent.click(cover());
    fireEvent.keyDown(screen.getByRole('group', { name: 'Índice' }), { key: 'ArrowRight' });
    expect(heading()).toHaveTextContent('Hades');
    fireEvent.keyDown(screen.getByRole('group', { name: /Entrada 1 de 3/ }), { key: 'ArrowLeft' });
    expect(heading()).toHaveTextContent('Índice');
  });

  it('goes straight to the entry of a game, with the focus on its heading', () => {
    render(<JournalBook items={items} layout="spread" />);
    fireEvent.click(cover());
    fireEvent.click(row('Hollow Knight'));
    expect(heading()).toHaveTextContent('Hollow Knight');
    expect(heading()).toHaveFocus();
    expect(screen.getByText('Entrada 3 de 3')).toBeInTheDocument();
    expect(live()).toHaveTextContent('Entrada 3 de 3: Hollow Knight');
  });

  it('turns a single page to get there, whatever the distance', () => {
    allowMotion();
    const { container } = render(<JournalBook items={items} layout="spread" />);
    fireEvent.click(cover());
    fireEvent.animationEnd(container.querySelector('.book-turn--cover')!);
    fireEvent.click(row('Hollow Knight'));
    expect(container.querySelectorAll('.book-turn__leaf')).toHaveLength(1);
    expect(turnLayer(container)).toHaveAttribute('data-direction', 'next');
  });

  it('opens the first page of the entry in a single page', () => {
    render(<JournalBook items={items} layout="single" />);
    fireEvent.click(cover());
    fireEvent.click(row('Celeste'));
    expect(screen.getByRole('region', { name: 'Primera página de Celeste' })).toBeInTheDocument();
  });

  it('leaves new entries to the pencil: the index has no button for them', () => {
    render(<JournalBook items={items} layout="spread" />);
    fireEvent.click(cover());
    expect(
      within(screen.getByRole('group', { name: 'Índice' })).queryByRole('button', {
        name: 'Nueva entrada',
      }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Nueva entrada' })).toHaveLength(1);
  });

  it('asks before leaving an entry with unsaved changes for the index', () => {
    render(<JournalBook items={items} layout="spread" openEntryFor="g1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Tu reseña' }), {
      target: { value: 'Algo nuevo' },
    });
    fireEvent.click(previous());
    expect(screen.getByRole('dialog', { name: '¿Descartar los cambios?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir escribiendo' }));
    expect(screen.getByRole('textbox', { name: 'Tu reseña' })).toHaveValue('Algo nuevo');

    fireEvent.click(previous());
    fireEvent.click(screen.getByRole('button', { name: 'Descartar los cambios' }));
    expect(heading()).toHaveTextContent('Índice');
  });

  it('is not where the book opens when it arrives with an entry to show', () => {
    render(<JournalBook items={items} layout="spread" openEntryFor="g2" />);
    expect(heading()).toHaveTextContent('Celeste');
    expect(screen.queryByRole('list', { name: 'Juegos del diario' })).not.toBeInTheDocument();
  });
});
