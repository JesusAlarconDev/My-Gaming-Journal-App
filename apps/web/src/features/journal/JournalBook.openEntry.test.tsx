import { screen } from '@testing-library/react';
import { render } from '@/test/render';
import { allowMotion } from '@/test/motion';
import { JournalBook } from './JournalBook';
import { COMPLETE_ENTRY, makeItem } from './testItems';

// From the oldest entry to the newest.
const items = [
  makeItem({ ...COMPLETE_ENTRY, id: 'e1' }, { id: 'g1', title: 'Hades' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e2' }, { id: 'g2', title: 'Celeste' }),
  makeItem({ ...COMPLETE_ENTRY, id: 'e3' }, { id: 'g3', title: 'Hollow Knight' }),
];

const cover = () => screen.queryByRole('button', { name: /Abrir el diario/ });
const entryTitle = () => screen.getByRole('heading', { level: 2 }).textContent;
const coverLayer = (container: HTMLElement) => container.querySelector('.book-turn--cover');

describe('JournalBook opened on an entry (from the Collection)', () => {
  it.each([
    ['the first', 'g1', 'Hades'],
    ['one in the middle', 'g2', 'Celeste'],
    ['the last', 'g3', 'Hollow Knight'],
  ])('opens straight on %s entry', (_name, gameId, title) => {
    render(<JournalBook items={items} layout="spread" openEntryFor={gameId} />);
    expect(cover()).not.toBeInTheDocument();
    expect(entryTitle()).toBe(title);
  });

  it('opens on the first page of the entry in a single page too', () => {
    render(<JournalBook items={items} layout="single" openEntryFor="g2" />);
    expect(cover()).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Primera página de Celeste' })).toBeInTheDocument();
    expect(screen.getByText('Entrada 2 de 3 · Página 1 de 2')).toBeInTheDocument();
  });

  it('names the entry in the book group, so a screen reader knows where it is', () => {
    render(<JournalBook items={items} layout="spread" openEntryFor="g2" />);
    expect(screen.getByRole('group', { name: 'Entrada 2 de 3: Celeste' })).toBeInTheDocument();
  });

  it('puts the focus on the heading of the entry', () => {
    render(<JournalBook items={items} layout="spread" openEntryFor="g3" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Hollow Knight' })).toHaveFocus();
  });

  it('does not play the cover opening animation, with motion allowed', () => {
    allowMotion();
    const { container } = render(<JournalBook items={items} layout="spread" openEntryFor="g2" />);
    expect(coverLayer(container)).not.toBeInTheDocument();
    expect(entryTitle()).toBe('Celeste');
  });

  it('does not play it with reduced motion either', () => {
    const { container } = render(<JournalBook items={items} layout="spread" openEntryFor="g2" />);
    expect(coverLayer(container)).not.toBeInTheDocument();
  });

  it('leaves the book closed for a game that has no entry', () => {
    render(<JournalBook items={items} layout="spread" openEntryFor="g-unknown" />);
    expect(cover()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('leaves the book closed when nothing is asked', () => {
    render(<JournalBook items={items} layout="spread" />);
    expect(cover()).toBeInTheDocument();
  });

  it('only reads the game when the book is first drawn', () => {
    const { rerender } = render(<JournalBook items={items} layout="spread" openEntryFor="g2" />);
    rerender(<JournalBook items={items} layout="spread" openEntryFor="g3" />);
    expect(entryTitle()).toBe('Celeste');
  });

  it('writes the new entry if it was asked for as well', () => {
    const collection = [
      ...items,
      {
        game: { id: 'g4', title: 'Journey', source: 'custom' as const, platforms: [], genres: [] },
      },
    ];
    render(
      <JournalBook
        items={items}
        collection={collection}
        layout="spread"
        startNewEntryFor="g4"
        openEntryFor="g2"
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Journey' })).toBeInTheDocument();
  });
});
