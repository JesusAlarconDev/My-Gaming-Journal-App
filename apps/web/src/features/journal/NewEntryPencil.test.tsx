import { fireEvent, render, screen } from '@testing-library/react';
import { EditPencil } from './EditPencil';
import { NewEntryPencil } from './NewEntryPencil';

describe('NewEntryPencil', () => {
  it('is a button named "Nueva entrada"', () => {
    render(<NewEntryPencil onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Nueva entrada' })).toBeInTheDocument();
  });

  it('draws a decorative icon and is a floating pencil', () => {
    render(<NewEntryPencil onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Nueva entrada' });
    expect(button).toHaveClass('book-pencil');
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('reports the press', () => {
    const onClick = vi.fn();
    render(<NewEntryPencil onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nueva entrada' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('can be reached and shows the focus', () => {
    render(<NewEntryPencil onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Nueva entrada' });
    button.focus();
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute('tabindex', '-1');
  });

  it('does nothing when inactive, but stays focusable and says so', () => {
    const onClick = vi.fn();
    render(<NewEntryPencil onClick={onClick} inactive />);
    const button = screen.getByRole('button', { name: 'Nueva entrada' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('EditPencil', () => {
  it('is a button named "Editar esta entrada"', () => {
    render(<EditPencil onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Editar esta entrada' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('reports the press', () => {
    const onClick = vi.fn();
    render(<EditPencil onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('can be reached with the keyboard', () => {
    render(<EditPencil onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Editar esta entrada' });
    button.focus();
    expect(button).toHaveFocus();
  });

  it('takes the position it is given', () => {
    render(<EditPencil onClick={vi.fn()} className="absolute top-3 right-17" />);
    expect(screen.getByRole('button', { name: 'Editar esta entrada' })).toHaveClass('right-17');
  });
});
