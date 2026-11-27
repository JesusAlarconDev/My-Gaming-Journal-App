import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Bookmark } from '@game-journal/contracts';
import { BookmarkPopover } from './BookmarkPopover';

const BOOKMARK: Bookmark = {
  entryId: 'e1',
  userId: 'u1',
  style: 'ribbon',
  color: 'sage',
  createdAt: '2026-11-26T00:00:00.000Z',
};

function setup() {
  const onUpdate = vi.fn();
  const onRemove = vi.fn();
  const onClose = vi.fn();
  function Host() {
    const anchor = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={anchor} type="button">
          Abrir
        </button>
        <p>Fuera</p>
        <BookmarkPopover
          bookmark={BOOKMARK}
          title="Hades"
          anchorRef={anchor}
          onUpdate={onUpdate}
          onRemove={onRemove}
          onClose={onClose}
        />
      </>
    );
  }
  render(<Host />);
  return { onUpdate, onRemove, onClose };
}

describe('BookmarkPopover', () => {
  it('is a dialog named after the game, kept away from the arrow keys of the book', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Marcapáginas de Hades' });
    expect(dialog).toHaveAttribute('data-book-keys', 'off');
    expect(dialog).not.toHaveAttribute('aria-modal');
  });

  it('offers the three styles and the six colours by name, with the chosen ones checked', () => {
    setup();
    for (const style of ['Cinta de tela', 'Pestaña de papel', 'Washi tape']) {
      expect(screen.getByRole('radio', { name: style })).toBeInTheDocument();
    }
    for (const color of ['Salvia', 'Rosa', 'Naranja', 'Azul', 'Mostaza', 'Cacao']) {
      expect(screen.getByRole('radio', { name: color })).toBeInTheDocument();
    }
    expect(screen.getByRole('radio', { name: 'Cinta de tela' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Salvia' })).toBeChecked();
  });

  it('puts the focus on the chosen style when it opens', () => {
    setup();
    expect(screen.getByRole('radio', { name: 'Cinta de tela' })).toHaveFocus();
  });

  it('applies a style or a colour at once, keeping the other', () => {
    const { onUpdate } = setup();
    fireEvent.click(screen.getByRole('radio', { name: 'Washi tape' }));
    expect(onUpdate).toHaveBeenLastCalledWith({ style: 'washi', color: 'sage' });
    fireEvent.click(screen.getByRole('radio', { name: 'Azul' }));
    expect(onUpdate).toHaveBeenLastCalledWith({ style: 'ribbon', color: 'blue' });
  });

  it('removes the bookmark', () => {
    const { onRemove } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar marcapáginas' }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('closes with Escape, giving the focus back to its button', () => {
    const { onClose } = setup();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Salvia' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('closes with a press outside, without moving the focus', () => {
    const { onClose } = setup();
    fireEvent.pointerDown(screen.getByText('Fuera'));
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it('leaves presses inside it and on its button alone', () => {
    const { onClose } = setup();
    fireEvent.pointerDown(screen.getByRole('radio', { name: 'Rosa' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Abrir' }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
