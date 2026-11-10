import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TextField } from './TextField';

const field = (props: Partial<Parameters<typeof TextField>[0]> = {}) => (
  <TextField label="Tu reseña" value="" onChange={vi.fn()} maxLength={100} {...props} />
);

describe('TextField', () => {
  it('is a text box named by its visible label', () => {
    render(field());
    const box = screen.getByRole('textbox', { name: 'Tu reseña' });
    expect(box.tagName).toBe('TEXTAREA');
  });

  it('shows the value it is given and reports what the player types', () => {
    const onChange = vi.fn();
    render(field({ value: 'Hola', onChange }));
    const box = screen.getByRole('textbox');
    expect(box).toHaveValue('Hola');
    fireEvent.change(box, { target: { value: 'Hola mundo' } });
    expect(onChange).toHaveBeenCalledWith('Hola mundo');
  });

  it('limits the length in the browser', () => {
    render(field({ maxLength: 100 }));
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '100');
  });

  it('looks like ruled paper', () => {
    render(field());
    expect(screen.getByRole('textbox')).toHaveClass('book-field', 'book-field--lines');
  });

  it('forwards its ref to the text area, so the page can move the focus there', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(field({ ref }));
    expect(ref.current).toBe(screen.getByRole('textbox'));
  });

  describe('the counter', () => {
    it('is not shown while there is plenty of room', () => {
      render(field({ value: 'a'.repeat(50) }));
      expect(screen.queryByText(/Te quedan/)).not.toBeInTheDocument();
    });

    it('appears near the limit and is read with the field', () => {
      render(field({ value: 'a'.repeat(95) }));
      const counter = screen.getByText('Te quedan 5 caracteres');
      expect(screen.getByRole('textbox')).toHaveAccessibleDescription(counter.textContent!);
    });

    it('shows zero characters left at the limit', () => {
      render(field({ value: 'a'.repeat(100) }));
      expect(screen.getByText('Te quedan 0 caracteres')).toBeInTheDocument();
    });

    it('appears from a tenth of the limit away', () => {
      const { rerender } = render(field({ value: 'a'.repeat(89) }));
      expect(screen.queryByText(/Te quedan/)).not.toBeInTheDocument();
      rerender(field({ value: 'a'.repeat(90) }));
      expect(screen.getByText('Te quedan 10 caracteres')).toBeInTheDocument();
    });
  });

  describe('an error', () => {
    it('is shown as text under the field and the field is marked as invalid', () => {
      render(field({ error: 'El texto es demasiado largo.' }));
      const box = screen.getByRole('textbox');
      expect(box).toBeInvalid();
      expect(box).toHaveAccessibleDescription('El texto es demasiado largo.');
      expect(screen.getByText('El texto es demasiado largo.')).toBeInTheDocument();
    });

    it('is read together with the counter when both are there', () => {
      render(field({ value: 'a'.repeat(98), error: 'Revisa el texto.' }));
      expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
        'Revisa el texto. Te quedan 2 caracteres',
      );
    });

    it('is not announced when there is none', () => {
      render(field());
      const box = screen.getByRole('textbox');
      expect(box).toBeValid();
      expect(box).not.toHaveAttribute('aria-describedby');
    });
  });
});
