import { fireEvent, render, screen } from '@testing-library/react';
import type { BookPosition } from '@/lib/book';
import { INDEX_START, entryPlace, type BookPlace } from '@/lib/bookPlace';
import { BookControls } from './BookControls';

const at = (entryIndex: number, side: BookPosition['side'] = 'first'): BookPlace =>
  entryPlace({ entryIndex, side });

function setup(place: BookPlace, layout: 'spread' | 'single', total = 6) {
  const onPrevious = vi.fn();
  const onNext = vi.fn();
  render(
    <BookControls
      place={place}
      layout={layout}
      rows={total}
      total={total}
      onPrevious={onPrevious}
      onNext={onNext}
    />,
  );
  return { onPrevious, onNext };
}

describe('BookControls', () => {
  it('names the buttons after the entry in a spread and shows the entry position', () => {
    setup(at(1), 'spread');
    expect(screen.getByRole('button', { name: 'Entrada anterior' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrada siguiente' })).toBeInTheDocument();
    expect(screen.getByText('Entrada 2 de 6')).toBeInTheDocument();
  });

  it('names the buttons after the page in single and shows entry and page', () => {
    setup(at(1, 'second'), 'single');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeInTheDocument();
    expect(screen.getByText('Entrada 2 de 6 · Página 2 de 2')).toBeInTheDocument();
  });

  it('calls back when the buttons are used in the middle of the book', () => {
    const { onPrevious, onNext } = setup(at(2), 'spread');
    fireEvent.click(screen.getByRole('button', { name: 'Entrada siguiente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrada anterior' }));
    expect(onNext).toHaveBeenCalledOnce();
    expect(onPrevious).toHaveBeenCalledOnce();
  });

  it('goes back from the first entry to the index', () => {
    const { onPrevious } = setup(at(0), 'spread');
    const previous = screen.getByRole('button', { name: 'Entrada anterior' });
    expect(previous).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(previous);
    expect(onPrevious).toHaveBeenCalledOnce();
  });

  it('marks the previous button inactive on the index, but keeps it focusable', () => {
    const { onPrevious } = setup(INDEX_START, 'spread');
    expect(screen.getByText('Índice')).toBeInTheDocument();
    const previous = screen.getByRole('button', { name: 'Entrada anterior' });
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(previous).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Entrada siguiente' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    fireEvent.click(previous);
    expect(onPrevious).not.toHaveBeenCalled();
  });

  it('marks the next button inactive on the last entry', () => {
    const { onNext } = setup(at(5), 'spread');
    const next = screen.getByRole('button', { name: 'Entrada siguiente' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('in single, only the last page of the last entry disables next', () => {
    setup(at(5), 'single');
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('in single, the last page of the last entry disables next and the index disables previous', () => {
    const { unmount } = render(
      <BookControls
        place={at(5, 'second')}
        layout="single"
        rows={6}
        total={6}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    unmount();
    setup(INDEX_START, 'single');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('with a single entry, only going back to the index is possible in a spread', () => {
    setup(at(0), 'spread', 1);
    expect(screen.getByRole('button', { name: 'Entrada anterior' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Entrada siguiente' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('with no entries, the index has both buttons inactive', () => {
    setup(INDEX_START, 'spread', 0);
    expect(screen.getByRole('button', { name: 'Entrada anterior' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Entrada siguiente' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.queryByText(/Entrada \d/)).not.toBeInTheDocument();
    expect(screen.getByText('Índice')).toBeInTheDocument();
  });

  it('counts the steps of a long index and goes on to the entries from its last one', () => {
    const { onNext } = setup({ at: 'index', page: 1 }, 'single', 9);
    expect(screen.getByText('Índice · 2 de 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(onNext).toHaveBeenCalledOnce();
  });

  describe('on the page of a new entry', () => {
    // Six saved entries plus the page being written: the new page is the seventh.
    const setupNew = (place: BookPlace, layout: 'spread' | 'single') => {
      const onPrevious = vi.fn();
      const onNext = vi.fn();
      render(
        <BookControls
          place={place}
          layout={layout}
          rows={6}
          total={7}
          isNew
          onPrevious={onPrevious}
          onNext={onNext}
        />,
      );
      return { onPrevious, onNext };
    };

    it('reads "Nueva entrada" instead of the entry number', () => {
      setupNew(at(6), 'spread');
      expect(screen.getByText('Nueva entrada')).toBeInTheDocument();
      expect(screen.queryByText(/Entrada \d/)).not.toBeInTheDocument();
    });

    it('reads the page too in single', () => {
      setupNew(at(6, 'second'), 'single');
      expect(screen.getByText('Nueva entrada · Página 2 de 2')).toBeInTheDocument();
    });

    it('goes back to the last entry, and cannot go on', () => {
      const { onPrevious, onNext } = setupNew(at(6), 'spread');
      fireEvent.click(screen.getByRole('button', { name: 'Entrada siguiente' }));
      expect(onNext).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Entrada anterior' }));
      expect(onPrevious).toHaveBeenCalledOnce();
    });

    it('in single, goes from the first page to the second and then stops', () => {
      const { onNext } = setupNew(at(6), 'single');
      expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveAttribute(
        'aria-disabled',
        'false',
      );
      fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
      expect(onNext).toHaveBeenCalledOnce();
    });
  });

  it('is a labelled group of native buttons', () => {
    setup(at(0), 'spread');
    const group = screen.getByRole('group', { name: 'Navegación del diario' });
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });
});
