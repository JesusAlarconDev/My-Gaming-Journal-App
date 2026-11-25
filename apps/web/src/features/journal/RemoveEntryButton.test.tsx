import { fireEvent, render, screen } from '@testing-library/react';
import { RemoveEntryButton } from './RemoveEntryButton';

describe('RemoveEntryButton', () => {
  it('is a button named "Eliminar esta entrada"', () => {
    render(<RemoveEntryButton onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Eliminar esta entrada' })).toBeInTheDocument();
  });

  it('calls back when pressed', () => {
    const onClick = vi.fn();
    render(<RemoveEntryButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar esta entrada' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('hides its icon from assistive technology', () => {
    const { container } = render(<RemoveEntryButton onClick={vi.fn()} />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
