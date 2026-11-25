import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Notice } from '@/hooks/useUndoNotice';
import { NOTICE_DURATION_MS, UndoNotice } from './UndoNotice';

const undoNotice = (undo = vi.fn(), id = 1): Notice => ({
  id,
  kind: 'undo',
  message: 'Entrada eliminada: Hades',
  undo,
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('UndoNotice', () => {
  it('keeps its live regions in the page even with nothing to say', () => {
    const { container } = render(<UndoNotice notice={null} onDismiss={vi.fn()} />);
    expect(container.querySelector('[aria-live="polite"]')).toBeInTheDocument();
    expect(container.querySelector('[aria-live="assertive"]')).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the message inside the polite region, with undo and close buttons', () => {
    const { container } = render(<UndoNotice notice={undoNotice()} onDismiss={vi.fn()} />);
    const region = container.querySelector('[aria-live="polite"]')!;
    expect(region).toHaveTextContent('Entrada eliminada: Hades');
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar aviso' })).toBeInTheDocument();
  });

  it('runs the undo action when "Deshacer" is pressed', () => {
    const undo = vi.fn();
    render(<UndoNotice notice={undoNotice(undo)} onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(undo).toHaveBeenCalledOnce();
  });

  it('disables "Deshacer" while it works and does not run it twice', async () => {
    let finish!: () => void;
    const undo = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<UndoNotice notice={undoNotice(undo)} onDismiss={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Deshacer' });

    fireEvent.click(button);
    fireEvent.click(button);
    expect(undo).toHaveBeenCalledOnce();
    expect(button).toHaveAttribute('aria-disabled', 'true');

    await act(async () => finish());
    expect(button).toHaveAttribute('aria-disabled', 'false');
  });

  it('closes with its button', () => {
    const onDismiss = vi.fn();
    render(<UndoNotice notice={undoNotice()} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('goes away by itself after ten seconds', () => {
    const onDismiss = vi.fn();
    render(<UndoNotice notice={undoNotice()} onDismiss={onDismiss} />);
    expect(NOTICE_DURATION_MS).toBe(10_000);
    tick(NOTICE_DURATION_MS - 1);
    expect(onDismiss).not.toHaveBeenCalled();
    tick(1);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('does not go away while the pointer or the focus is on it', () => {
    const onDismiss = vi.fn();
    render(<UndoNotice notice={undoNotice()} onDismiss={onDismiss} />);
    const undo = screen.getByRole('button', { name: 'Deshacer' });

    fireEvent.focus(undo);
    tick(60_000);
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(undo, { relatedTarget: document.body });
    tick(NOTICE_DURATION_MS);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('counts the time again for a new notice', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(
      <UndoNotice notice={undoNotice(vi.fn(), 1)} onDismiss={onDismiss} />,
    );
    tick(8_000);
    rerender(<UndoNotice notice={undoNotice(vi.fn(), 2)} onDismiss={onDismiss} />);
    tick(8_000);
    expect(onDismiss).not.toHaveBeenCalled();
    tick(2_000);
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('shows a failure in the assertive region, without an undo button', () => {
    const { container } = render(
      <UndoNotice notice={{ id: 1, kind: 'error', message: 'No se pudo' }} onDismiss={vi.fn()} />,
    );
    expect(container.querySelector('[aria-live="assertive"]')).toHaveTextContent('No se pudo');
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar aviso' })).toBeInTheDocument();
  });

  it('only announces an information message: the text is hidden and there are no buttons', () => {
    const { container } = render(
      <UndoNotice
        notice={{ id: 1, kind: 'info', message: 'Entrada restaurada: Hades' }}
        onDismiss={vi.fn()}
      />,
    );
    const region = container.querySelector('[aria-live="polite"]')!;
    expect(region).toHaveTextContent('Entrada restaurada: Hades');
    expect(region.querySelector('.sr-only')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not take the focus when it appears', () => {
    const { rerender } = render(<UndoNotice notice={null} onDismiss={vi.fn()} />);
    rerender(<UndoNotice notice={undoNotice()} onDismiss={vi.fn()} />);
    expect(document.body).toHaveFocus();
  });
});
