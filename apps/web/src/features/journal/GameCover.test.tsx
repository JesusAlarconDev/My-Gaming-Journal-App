import { render, screen } from '@testing-library/react';
import { GameCover } from './GameCover';

describe('GameCover', () => {
  it('shows the image of the game with a descriptive alt text', () => {
    render(<GameCover game={{ title: 'Hades', coverUrl: '/hades.png' }} />);
    const image = screen.getByRole('img', { name: 'Portada de Hades' });
    expect(image).toHaveAttribute('src', '/hades.png');
    expect(image).toHaveAttribute('loading', 'lazy');
  });

  it('shows a placeholder with the initial of the title, hidden from assistive tech, without an image', () => {
    const { container } = render(<GameCover game={{ title: 'celeste' }} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const placeholder = container.querySelector('[aria-hidden="true"]');
    expect(placeholder).toHaveTextContent('C');
  });

  it('keeps the 3:4 shape that the first page expects', () => {
    const { container } = render(<GameCover game={{ title: 'Hades' }} />);
    expect(container.firstElementChild).toHaveClass('aspect-3/4', 'w-24', 'shrink-0');
  });

  it('accepts extra classes', () => {
    const { container } = render(<GameCover game={{ title: 'Hades' }} className="mx-auto" />);
    expect(container.firstElementChild).toHaveClass('mx-auto', 'aspect-3/4');
  });
});
