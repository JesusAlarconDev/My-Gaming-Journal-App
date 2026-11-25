import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

const props = {
  title: '¿Descartar los cambios?',
  description: 'Lo que has escrito no se ha guardado.',
  confirmLabel: 'Descartar los cambios',
  cancelLabel: 'Seguir escribiendo',
};

describe('ConfirmDialog', () => {
  it('draws nothing while it is closed', () => {
    render(<ConfirmDialog {...props} open={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(props.title)).not.toBeInTheDocument();
  });

  it('opens as a modal dialog named by its title and described by its text', () => {
    render(<ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: props.title });
    expect(dialog).toHaveAccessibleDescription(props.description);
    expect(dialog).toHaveAttribute('open');
  });

  it('asks the browser for a modal dialog, which keeps the focus inside and the rest inert', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(<ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(showModal).toHaveBeenCalledTimes(1);
    showModal.mockRestore();
  });

  it('puts the focus on the safe button', () => {
    render(<ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: props.cancelLabel })).toHaveFocus();
  });

  it('confirms with the destructive button', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} open onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: props.confirmLabel }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancels with the safe button', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} open onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: props.cancelLabel }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancels with Escape, which the browser reports as a cancel event, and stays open until told', () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={onCancel} />);
    const dialog = screen.getByRole('dialog');
    const event = new Event('cancel', { cancelable: true, bubbles: false });
    dialog.dispatchEvent(event);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(dialog).toBeInTheDocument();
  });

  it('draws the confirming button as a danger button when it is destructive', () => {
    const { rerender } = render(
      <ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    const confirm = () => screen.getByRole('button', { name: props.confirmLabel });
    expect(confirm().className).not.toContain('bg-rose-deep');

    rerender(<ConfirmDialog {...props} open destructive onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(confirm().className).toContain('bg-rose-deep');
    // The safe button keeps the focus and the primary look.
    expect(screen.getByRole('button', { name: props.cancelLabel })).toHaveFocus();
  });

  it('ignores confirming, cancelling and Escape while busy, and says the buttons are disabled', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} open busy onConfirm={onConfirm} onCancel={onCancel} />);
    const confirm = screen.getByRole('button', { name: props.confirmLabel });
    const cancel = screen.getByRole('button', { name: props.cancelLabel });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(cancel).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(confirm);
    fireEvent.click(cancel);
    const event = new Event('cancel', { cancelable: true, bubbles: false });
    screen.getByRole('dialog').dispatchEvent(event);

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true); // The browser must not close it by itself either.
    expect(cancel).toHaveFocus();
  });

  it('works as before when it is not busy', () => {
    render(<ConfirmDialog {...props} open onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: props.confirmLabel })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('gives the focus back to where it was when it closes', () => {
    function Harness({ open }: { open: boolean }) {
      return (
        <>
          <button>Origin</button>
          <ConfirmDialog {...props} open={open} onConfirm={vi.fn()} onCancel={vi.fn()} />
        </>
      );
    }
    const { rerender } = render(<Harness open={false} />);
    screen.getByRole('button', { name: 'Origin' }).focus();
    rerender(<Harness open />);
    expect(screen.getByRole('button', { name: props.cancelLabel })).toHaveFocus();
    rerender(<Harness open={false} />);
    expect(screen.getByRole('button', { name: 'Origin' })).toHaveFocus();
  });

  it('does not try to focus something that is gone when it closes', () => {
    function Harness({ open, showOrigin }: { open: boolean; showOrigin: boolean }) {
      return (
        <>
          {showOrigin && <button>Origin</button>}
          <ConfirmDialog {...props} open={open} onConfirm={vi.fn()} onCancel={vi.fn()} />
        </>
      );
    }
    const { rerender } = render(<Harness open={false} showOrigin />);
    screen.getByRole('button', { name: 'Origin' }).focus();
    rerender(<Harness open showOrigin />);
    expect(() => rerender(<Harness open={false} showOrigin={false} />)).not.toThrow();
  });
});
