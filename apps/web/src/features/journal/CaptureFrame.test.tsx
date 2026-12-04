import { fireEvent, screen } from '@testing-library/react';
import { render } from '@/test/render';
import { CaptureFrame } from './CaptureFrame';

describe('CaptureFrame', () => {
  it('shows the screenshot with descriptive alt text, not as a button by itself', () => {
    render(<CaptureFrame n={2} gameTitle="Hades" src="/shot.png" />);
    const image = screen.getByRole('img', { name: 'Captura 2 de Hades' });
    expect(image).toHaveAttribute('src', '/shot.png');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('can be pressed to see it big', () => {
    const onOpen = vi.fn();
    render(<CaptureFrame n={2} gameTitle="Hades" src="/shot.png" onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver captura 2 de Hades en grande' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('says so when the picture cannot be loaded, and tries another address', () => {
    const { rerender } = render(
      <CaptureFrame n={1} gameTitle="Hades" src="/gone.png" onOpen={() => {}} />,
    );
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo cargar la captura 1 de Hades')).toBeInTheDocument();

    rerender(<CaptureFrame n={1} gameTitle="Hades" src="/other.png" onOpen={() => {}} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/other.png');
  });

  it('keeps a very long game title in the alt text', () => {
    const title = 'A'.repeat(200);
    render(<CaptureFrame n={3} gameTitle={title} src="/x.png" />);
    expect(screen.getByRole('img', { name: `Captura 3 de ${title}` })).toBeInTheDocument();
  });
});
