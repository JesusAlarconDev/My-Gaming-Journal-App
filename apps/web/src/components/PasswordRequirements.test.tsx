import { screen, within } from '@testing-library/react';
import { render } from '@/test/render';
import { PasswordRequirements } from './PasswordRequirements';

const items = () => within(screen.getByRole('list')).getAllByRole('listitem');
const texts = () => items().map((item) => item.textContent);

describe('PasswordRequirements', () => {
  it('sums the rules up in one line before anything is typed (CA 26)', () => {
    const { container } = render(<PasswordRequirements id="rules" password="" />);
    expect(container.querySelector('#rules')).toHaveTextContent(
      'Mínimo 12 caracteres, con mayúscula, minúscula y un símbolo.',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('lists the four rules once something is typed (CA 26)', () => {
    render(<PasswordRequirements id="rules" password="a" />);
    expect(screen.getByText('La contraseña necesita:')).toBeInTheDocument();
    expect(texts()).toEqual([
      'Al menos 12 caracteres (pendiente)',
      'Una letra mayúscula (pendiente)',
      'Una letra minúscula (cumplido)',
      'Un símbolo (por ejemplo ! # €) (pendiente)',
    ]);
  });

  it('says in words which rules are met, not only with colour (CA 20)', () => {
    render(<PasswordRequirements id="rules" password="cozy-journal" />);
    expect(texts()).toEqual([
      'Al menos 12 caracteres (cumplido)',
      'Una letra mayúscula (pendiente)',
      'Una letra minúscula (cumplido)',
      'Un símbolo (por ejemplo ! # €) (cumplido)',
    ]);
  });

  it('shows the longest length only once it is broken', () => {
    render(<PasswordRequirements id="rules" password={`Aa!${'x'.repeat(130)}`} />);
    expect(texts().at(-1)).toBe('Como mucho 128 caracteres (pendiente)');
  });

  it('is not announced on every key press', () => {
    const { container } = render(<PasswordRequirements id="rules" password="x" />);
    expect(container.querySelector('[aria-live]')).toBeNull();
    expect(container.querySelector('#rules')).not.toBeNull();
  });
});
