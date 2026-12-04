import { render, screen } from '@testing-library/react';
import type { Game } from '@game-journal/contracts';
import type { BookLayout, BookSide } from '@/lib/book';
import { emptyDraft, type EntryDraft } from '@/lib/entryDraft';
import type { CollectionItem } from '@/lib/library';
import { EditSpread } from './EditSpread';
import { captureEditing } from './testItems';

const game = (id: string, title: string): Game => ({
  id,
  title,
  source: 'custom',
  platforms: [],
  genres: [],
});
const collection: CollectionItem[] = [{ game: game('hollow', 'Hollow Knight') }];

function setup(layout: BookLayout, side: BookSide = 'first', draft: EntryDraft = emptyDraft()) {
  return render(
    <EditSpread
      draft={draft}
      errors={{}}
      collection={collection}
      position={{ entryIndex: 0, side }}
      layout={layout}
      today="2026-11-09"
      onChange={vi.fn()}
      onGoToEntry={vi.fn()}
      captureEditing={captureEditing()}
    />,
  );
}

describe('EditSpread', () => {
  describe('in a spread', () => {
    it('shows both pages at once, with the spine between them', () => {
      const { container } = setup('spread');
      expect(screen.getByRole('combobox', { name: 'Juego' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
      expect(container.querySelector('.book-sheet--spread')).toBeInTheDocument();
      expect(container.querySelector('.book-spine')).toBeInTheDocument();
    });

    it('shows both pages whichever side the position points to', () => {
      setup('spread', 'second');
      expect(screen.getByRole('combobox', { name: 'Juego' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
    });

    it('does not repeat the name of the game as a running head', () => {
      setup('spread', 'first', emptyDraft('hollow'));
      expect(screen.getAllByText('Hollow Knight')).toHaveLength(1);
    });
  });

  describe('in a single page', () => {
    it('shows only the first page when the position is on it', () => {
      const { container } = setup('single', 'first');
      expect(screen.getByRole('combobox', { name: 'Juego' })).toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: 'Estado' })).not.toBeInTheDocument();
      expect(container.querySelector('.book-sheet--spread')).not.toBeInTheDocument();
      expect(container.querySelector('.book-spine')).not.toBeInTheDocument();
    });

    it('shows only the second page when the position is on it, with the game as running head', () => {
      setup('single', 'second', emptyDraft('hollow'));
      expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Tu reseña' })).not.toBeInTheDocument();
      expect(screen.getByText('Hollow Knight')).toBeInTheDocument();
    });

    it('keeps what was written when the page changes', () => {
      const draft: EntryDraft = { ...emptyDraft('hollow'), review: 'Una joya.', status: 'playing' };
      const { rerender } = setup('single', 'first', draft);
      expect(screen.getByRole('textbox', { name: 'Tu reseña' })).toHaveValue('Una joya.');

      const props = {
        draft,
        errors: {},
        collection,
        today: '2026-11-09',
        onChange: vi.fn(),
        onGoToEntry: vi.fn(),
        captureEditing: captureEditing(),
      };
      rerender(
        <EditSpread {...props} position={{ entryIndex: 0, side: 'second' }} layout="single" />,
      );
      expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('playing');

      rerender(
        <EditSpread {...props} position={{ entryIndex: 0, side: 'first' }} layout="single" />,
      );
      expect(screen.getByRole('textbox', { name: 'Tu reseña' })).toHaveValue('Una joya.');
    });
  });

  it('can lock the game, as when an entry is edited', () => {
    render(
      <EditSpread
        draft={emptyDraft('hollow')}
        errors={{}}
        collection={collection}
        position={{ entryIndex: 0, side: 'first' }}
        layout="spread"
        today="2026-11-09"
        gameLocked
        onChange={vi.fn()}
        onGoToEntry={vi.fn()}
        captureEditing={captureEditing()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Cambiar de juego' })).not.toBeInTheDocument();
  });
});
