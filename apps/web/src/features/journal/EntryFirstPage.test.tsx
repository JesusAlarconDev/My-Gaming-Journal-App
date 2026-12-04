import { fireEvent, screen, within } from '@testing-library/react';
import { render } from '@/test/render';
import { EntryFirstPage } from './EntryFirstPage';
import { COMPLETE_ENTRY, makeItem, makeCaptures } from './testItems';

describe('EntryFirstPage', () => {
  it('shows the name, cover, three captures, rating and text of a complete entry', () => {
    const captures3 = makeCaptures('/a.png', '/b.png', '/c.png');
    render(<EntryFirstPage item={makeItem({ ...COMPLETE_ENTRY, captures: captures3 })} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Hades' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 de 5 estrellas' })).toBeInTheDocument();
    expect(screen.getByText('Morir nunca se sintió tan bien.')).toBeInTheDocument();
    const captures = screen.getByRole('group', { name: 'Capturas' });
    expect(captures.children).toHaveLength(3);
  });

  it('uses the cover image when the game has one, with alt text', () => {
    render(<EntryFirstPage item={makeItem({}, { coverUrl: '/hades.png' })} />);
    expect(screen.getByRole('img', { name: 'Portada de Hades' })).toHaveAttribute(
      'src',
      '/hades.png',
    );
  });

  it('falls back to a generated cover without an image', () => {
    render(<EntryFirstPage item={makeItem()} />);
    expect(screen.queryByRole('img', { name: /Portada/ })).not.toBeInTheDocument();
    expect(screen.getByText('H')).toBeInTheDocument();
  });

  describe('captures', () => {
    const captures = () => screen.getByRole('group', { name: 'Capturas' });
    const show = (...urls: string[]) =>
      render(<EntryFirstPage item={makeItem({ captures: makeCaptures(...urls) })} />);

    it('shows nothing in their place without captures', () => {
      show();
      expect(screen.queryByRole('group', { name: 'Capturas' })).not.toBeInTheDocument();
    });

    it.each([1, 2])('shows only the %i there are, centred and a little bigger', (count) => {
      show(...['/a.png', '/b.png'].slice(0, count));
      expect(captures().children).toHaveLength(count);
      expect(captures()).toHaveClass('justify-center');
      for (const frame of captures().children) expect(frame).toHaveClass('basis-[38%]');
    });

    it('shares the row between three', () => {
      show('/a.png', '/b.png', '/c.png');
      expect(within(captures()).getAllByRole('img')).toHaveLength(3);
      for (const frame of captures().children) expect(frame).toHaveClass('flex-1');
    });

    it('shows only the first 3 when there are more', () => {
      show('/a.png', '/b.png', '/c.png', '/d.png', '/e.png');
      const shown = within(captures()).getAllByRole('img');
      expect(shown.map((img) => img.getAttribute('src'))).toEqual(['/a.png', '/b.png', '/c.png']);
    });

    it('shows the one pressed big, with arrows over the ones of the entry', () => {
      show('/a.png', '/b.png');
      const thumbnail = screen.getByRole('button', { name: 'Ver captura 2 de Hades en grande' });
      thumbnail.focus();
      fireEvent.click(thumbnail);
      const viewer = screen.getByRole('dialog', { name: 'Capturas de Hades' });
      expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/b.png?full');
      expect(within(viewer).getByText('2 de 2')).toBeInTheDocument();
      fireEvent.click(within(viewer).getByRole('button', { name: 'Captura siguiente' }));
      expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/a.png?full');
      fireEvent.click(within(viewer).getByRole('button', { name: 'Cerrar la captura' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(thumbnail).toHaveFocus();
    });
  });

  it('handles a minimal entry: no rating, no review, no images', () => {
    render(<EntryFirstPage item={makeItem()} />);
    expect(screen.getByRole('img', { name: 'Sin valoración' })).toBeInTheDocument();
    expect(screen.getByText('Sin reseña todavía')).toBeInTheDocument();
  });

  it('keeps a very long title in the page and lets it wrap', () => {
    const title = 'Título larguísimo '.repeat(20).trim();
    render(<EntryFirstPage item={makeItem({}, { title })} />);
    const heading = screen.getByRole('heading', { level: 2, name: title });
    expect(heading).toHaveClass('break-words');
  });

  it('keeps a very long review fully in the DOM, on a page that scrolls and can be focused', () => {
    const review = 'Una reseña muy larga. '.repeat(200).trim();
    render(<EntryFirstPage item={makeItem({ review })} />);
    expect(screen.getByText(review)).toBeInTheDocument();
    const page = screen.getByRole('region', { name: 'Primera página de Hades' });
    expect(page).toHaveClass('overflow-y-auto');
    expect(page).toHaveAttribute('tabindex', '0');
  });

  it('preserves line breaks written by the player', () => {
    render(<EntryFirstPage item={makeItem({ review: 'Línea 1\nLínea 2' })} />);
    expect(screen.getByText(/Línea 1/)).toHaveClass('whitespace-pre-line');
  });

  describe('compact captures (narrow book)', () => {
    const images = ['/a.png', '/b.png', '/c.png'];
    const group = () => screen.getByRole('group', { name: 'Capturas' });
    const next = () => screen.getByRole('button', { name: 'Captura siguiente' });

    it('shows three frames in a row by default and no carousel controls', () => {
      render(<EntryFirstPage item={makeItem({ captures: makeCaptures(...images) })} />);
      expect(within(group()).getAllByRole('img')).toHaveLength(3);
      expect(screen.queryByRole('button', { name: /^Captura/ })).not.toBeInTheDocument();
    });

    it('shows a single capture with controls when compact', () => {
      render(
        <EntryFirstPage item={makeItem({ captures: makeCaptures(...images) })} compactCaptures />,
      );
      expect(within(group()).getAllByRole('img')).toHaveLength(1);
      expect(screen.getByText('Captura 1 de 3')).toBeInTheDocument();
      fireEvent.click(next());
      expect(within(group()).getByRole('img')).toHaveAttribute('src', '/b.png');
      expect(screen.getByText('Captura 2 de 3')).toBeInTheDocument();
    });

    it('keeps the capture on show when the book crosses the threshold and comes back', () => {
      const item = makeItem({ captures: makeCaptures(...images) });
      const { rerender } = render(<EntryFirstPage item={item} compactCaptures />);
      fireEvent.click(next());
      fireEvent.click(next());
      expect(screen.getByText('Captura 3 de 3')).toBeInTheDocument();

      rerender(<EntryFirstPage item={item} compactCaptures={false} />);
      expect(within(group()).getAllByRole('img')).toHaveLength(3);

      rerender(<EntryFirstPage item={item} compactCaptures />);
      expect(screen.getByText('Captura 3 de 3')).toBeInTheDocument();
      expect(within(group()).getByRole('img')).toHaveAttribute('src', '/c.png');
    });

    it('shows nothing when there are no captures', () => {
      render(<EntryFirstPage item={makeItem()} compactCaptures />);
      expect(screen.queryByRole('group', { name: 'Capturas' })).not.toBeInTheDocument();
      expect(screen.queryByText(/Captura \d de/)).not.toBeInTheDocument();
    });

    it('opens the capture on show big', () => {
      render(
        <EntryFirstPage item={makeItem({ captures: makeCaptures(...images) })} compactCaptures />,
      );
      fireEvent.click(next());
      fireEvent.click(screen.getByRole('button', { name: 'Ver captura 2 de Hades en grande' }));
      const viewer = screen.getByRole('dialog', { name: 'Capturas de Hades' });
      expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/b.png?full');
    });

    it('only walks through the first three of more than three images', () => {
      render(
        <EntryFirstPage
          item={makeItem({ captures: makeCaptures(...images, '/d.png', '/e.png') })}
          compactCaptures
        />,
      );
      fireEvent.click(next());
      fireEvent.click(next());
      fireEvent.click(next());
      expect(within(group()).getByRole('img')).toHaveAttribute('src', '/c.png');
    });

    it('starts again on the first capture for another entry', () => {
      const a = makeItem({ id: 'a', captures: makeCaptures(...images) });
      const b = makeItem({ id: 'b', captures: makeCaptures(...images) });
      const { rerender } = render(<EntryFirstPage key="a" item={a} compactCaptures />);
      fireEvent.click(next());
      rerender(<EntryFirstPage key="b" item={b} compactCaptures />);
      expect(screen.getByText('Captura 1 de 3')).toBeInTheDocument();
    });
  });
});
