import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CaptureCarousel } from './CaptureCarousel';
import { makeCaptures } from './testItems';

const THREE = ['/a.png', '/b.png', '/c.png'];

function Harness({ images, start = 0 }: { images: string[]; start?: number }) {
  const [index, setIndex] = useState(start);
  return (
    <CaptureCarousel
      captures={makeCaptures(...images)}
      gameTitle="Hades"
      index={index}
      onIndexChange={setIndex}
    />
  );
}

const next = () => screen.getByRole('button', { name: 'Captura siguiente' });
const previous = () => screen.getByRole('button', { name: 'Captura anterior' });
const indicator = () => screen.getByText(/^Captura \d de \d$/);

describe('CaptureCarousel', () => {
  it('shows a single capture at a time, starting with the first', () => {
    render(<Harness images={THREE} />);
    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute('src', '/a.png');
    expect(images[0]).toHaveAccessibleName('Captura 1 de Hades');
    expect(indicator()).toHaveTextContent('Captura 1 de 3');
  });

  it('moves between the three captures with the right and left buttons', () => {
    render(<Harness images={THREE} />);
    fireEvent.click(next());
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b.png');
    expect(indicator()).toHaveTextContent('Captura 2 de 3');
    fireEvent.click(next());
    expect(screen.getByRole('img')).toHaveAttribute('src', '/c.png');
    fireEvent.click(previous());
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b.png');
  });

  it('disables the previous button on the first capture and the next one on the last', () => {
    render(<Harness images={THREE} />);
    expect(previous()).toHaveAttribute('aria-disabled', 'true');
    expect(next()).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(next());
    expect(previous()).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(next());
    expect(next()).toHaveAttribute('aria-disabled', 'true');
    expect(previous()).toHaveAttribute('aria-disabled', 'false');
  });

  it('does not move or wrap around past the ends, and keeps the buttons focusable', () => {
    render(<Harness images={THREE} />);
    fireEvent.click(previous());
    expect(indicator()).toHaveTextContent('Captura 1 de 3');
    expect(previous()).not.toBeDisabled();
    fireEvent.click(next());
    fireEvent.click(next());
    fireEvent.click(next());
    fireEvent.click(next());
    expect(indicator()).toHaveTextContent('Captura 3 de 3');
    expect(screen.getByRole('img')).toHaveAttribute('src', '/c.png');
  });

  it('handles repeated quick clicks one step at a time', () => {
    render(<Harness images={THREE} />);
    for (let i = 0; i < 10; i++) fireEvent.click(next());
    expect(indicator()).toHaveTextContent('Captura 3 de 3');
    for (let i = 0; i < 10; i++) fireEvent.click(previous());
    expect(indicator()).toHaveTextContent('Captura 1 de 3');
  });

  it('announces the position through a polite live region', () => {
    render(<Harness images={THREE} />);
    expect(indicator()).toHaveAttribute('aria-live', 'polite');
  });

  it('walks through the captures there are, without empty positions', () => {
    render(<Harness images={['/a.png', '/b.png']} />);
    expect(indicator()).toHaveTextContent('Captura 1 de 2');
    fireEvent.click(next());
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b.png');
    expect(indicator()).toHaveTextContent('Captura 2 de 2');
    expect(next()).toHaveAttribute('aria-disabled', 'true');
  });

  it('has no arrows nor indicator with a single capture, as wide as between the arrows', () => {
    render(<Harness images={['/a.png']} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/a.png');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Captura \d de/)).not.toBeInTheDocument();
    const row = screen.getByRole('group').firstElementChild!;
    expect(row.children).toHaveLength(3);
    expect(row.children[0]).toHaveClass('w-11');
    expect(row.children[1]).toHaveClass('flex-1');
  });

  it('shows the last one when there are fewer than the one it was on', () => {
    render(<Harness images={['/a.png', '/b.png']} start={2} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b.png');
    expect(indicator()).toHaveTextContent('Captura 2 de 2');
  });

  it('draws nothing without captures', () => {
    render(<Harness images={[]} />);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('says which capture was pressed', () => {
    const onOpen = vi.fn();
    render(
      <CaptureCarousel
        captures={makeCaptures(...THREE)}
        gameTitle="Hades"
        index={1}
        onIndexChange={() => {}}
        onOpen={onOpen}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ver captura 2 de Hades en grande' }));
    expect(onOpen).toHaveBeenCalledWith(1);
  });

  it('tells the parent which capture to show instead of keeping its own state', () => {
    const onIndexChange = vi.fn();
    render(
      <CaptureCarousel
        captures={makeCaptures(...THREE)}
        gameTitle="Hades"
        index={1}
        onIndexChange={onIndexChange}
      />,
    );
    fireEvent.click(next());
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
    fireEvent.click(previous());
    expect(onIndexChange).toHaveBeenLastCalledWith(0);
  });

  it('does not call back when a disabled button is pressed', () => {
    const onIndexChange = vi.fn();
    render(
      <CaptureCarousel
        captures={makeCaptures(...THREE)}
        gameTitle="Hades"
        index={0}
        onIndexChange={onIndexChange}
      />,
    );
    fireEvent.click(previous());
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('is operable with the keyboard through native buttons', () => {
    render(<Harness images={THREE} />);
    expect(next().tagName).toBe('BUTTON');
    expect(previous().tagName).toBe('BUTTON');
    next().focus();
    expect(next()).toHaveFocus();
  });
});
