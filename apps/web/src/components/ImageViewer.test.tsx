import { useState } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { render } from '@/test/render';
import { ImageViewer } from './ImageViewer';

function Harness({ urls }: { urls: string[] }) {
  const [shown, setShown] = useState<number>();
  return (
    <>
      <button type="button" onClick={() => setShown(0)}>
        ver
      </button>
      {shown !== undefined && (
        <ImageViewer
          label="Fotos"
          urls={urls}
          index={shown}
          altFor={(n) => `Foto ${n}`}
          onChange={setShown}
          onClose={() => setShown(undefined)}
        />
      )}
    </>
  );
}

function open(urls = ['/a.png', '/b.png', '/c.png']) {
  render(<Harness urls={urls} />);
  const origin = screen.getByRole('button', { name: 'ver' });
  origin.focus();
  fireEvent.click(origin);
  return origin;
}
const viewer = () => screen.getByRole('dialog', { name: 'Fotos' });
const picture = () => within(viewer()).getByRole('img');

describe('ImageViewer', () => {
  it('goes round with its buttons and the arrow keys', () => {
    open();
    expect(picture()).toHaveAttribute('src', '/a.png');
    fireEvent.click(within(viewer()).getByRole('button', { name: 'Captura anterior' }));
    expect(picture()).toHaveAccessibleName('Foto 3');
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(picture()).toHaveAccessibleName('Foto 1');
  });

  it('keeps its arrow keys from the book behind it', () => {
    open();
    expect(viewer()).toHaveAttribute('data-book-keys', 'off');
  });

  it('has no arrows with a single picture', () => {
    open(['/a.png']);
    expect(within(viewer()).getAllByRole('button')).toHaveLength(1);
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(picture()).toHaveAttribute('src', '/a.png');
  });

  it.each([
    ['Escape', () => fireEvent(viewer(), new Event('cancel', { cancelable: true }))],
    ['pressing outside', () => fireEvent.click(viewer())],
  ])('closes with %s and gives the focus back', (_, close) => {
    const origin = open();
    close();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(origin).toHaveFocus();
  });
});
