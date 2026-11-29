import { render, screen } from '@testing-library/react';
import { TextField } from './TextField';

describe('TextField', () => {
  it('is named by its label', () => {
    render(<TextField label="Email" type="email" autoComplete="email" />);
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('is described by its hint and by more content when asked', () => {
    render(
      <>
        <TextField label="Contraseña" hint="Una pista" describedBy="rules" />
        <ul id="rules">
          <li>12 caracteres</li>
        </ul>
      </>,
    );
    expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(
      'Una pista 12 caracteres',
    );
  });

  it('is marked invalid and described by its error (CA 20)', () => {
    render(<TextField label="Email" hint="Una pista" error="Escribe un email válido." />);
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Una pista Escribe un email válido.');
  });
});
