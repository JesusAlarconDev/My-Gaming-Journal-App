import { fireEvent, render, screen } from '@testing-library/react';
import { PlayedFields, type PlayedValues } from './PlayedFields';

const EMPTY: PlayedValues = { startedAt: '', completedAt: '', hours: '', minutes: '' };

const fields = (
  props: Partial<Parameters<typeof PlayedFields>[0]> = {},
): Parameters<typeof PlayedFields>[0] => ({
  values: EMPTY,
  errors: {},
  max: '2026-11-09',
  onChange: vi.fn(),
  ...props,
});

describe('PlayedFields', () => {
  it('has a labelled field for each of the four values', () => {
    render(<PlayedFields {...fields()} />);
    expect(screen.getByLabelText('Empecé el')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Terminé el')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Horas')).toHaveAttribute('type', 'number');
    expect(screen.getByLabelText('Minutos')).toHaveAttribute('type', 'number');
  });

  it('groups the hours and the minutes under "Tiempo jugado"', () => {
    render(<PlayedFields {...fields()} />);
    const group = screen.getByRole('group', { name: 'Tiempo jugado' });
    expect(group).toContainElement(screen.getByLabelText('Horas'));
    expect(group).toContainElement(screen.getByLabelText('Minutos'));
    expect(group).not.toContainElement(screen.getByLabelText('Empecé el'));
  });

  it('does not let the days go past today', () => {
    render(<PlayedFields {...fields({ max: '2026-11-09' })} />);
    expect(screen.getByLabelText('Empecé el')).toHaveAttribute('max', '2026-11-09');
    expect(screen.getByLabelText('Terminé el')).toHaveAttribute('max', '2026-11-09');
  });

  it('limits the minutes to 0 to 59 and the hours to 0 or more, in whole numbers', () => {
    render(<PlayedFields {...fields()} />);
    const hours = screen.getByLabelText('Horas');
    const minutes = screen.getByLabelText('Minutos');
    expect(hours).toHaveAttribute('min', '0');
    expect(hours).not.toHaveAttribute('max');
    expect(minutes).toHaveAttribute('min', '0');
    expect(minutes).toHaveAttribute('max', '59');
    expect(hours).toHaveAttribute('step', '1');
    expect(minutes).toHaveAttribute('step', '1');
  });

  it('shows the values it is given', () => {
    render(
      <PlayedFields
        {...fields({
          values: { startedAt: '2026-09-02', completedAt: '2026-09-30', hours: '73', minutes: '5' },
        })}
      />,
    );
    expect(screen.getByLabelText('Empecé el')).toHaveValue('2026-09-02');
    expect(screen.getByLabelText('Terminé el')).toHaveValue('2026-09-30');
    expect(screen.getByLabelText('Horas')).toHaveValue(73);
    expect(screen.getByLabelText('Minutos')).toHaveValue(5);
  });

  it.each([
    ['Empecé el', 'startedAt', '2026-05-05'],
    ['Terminé el', 'completedAt', '2026-06-06'],
    ['Horas', 'hours', '12'],
    ['Minutos', 'minutes', '30'],
  ] as const)('reports a change in %s with its field name', (label, field, value) => {
    const onChange = vi.fn();
    render(<PlayedFields {...fields({ onChange })} />);
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    expect(onChange).toHaveBeenCalledWith(field, value);
  });

  describe('errors', () => {
    it('are shown under their own field, which is marked invalid and reads the error', () => {
      render(
        <PlayedFields
          {...fields({
            errors: {
              completedAt: 'La fecha de fin no puede ser anterior a la de inicio.',
              minutes: 'Escribe unos minutos entre 0 y 59.',
            },
          })}
        />,
      );
      const completed = screen.getByLabelText('Terminé el');
      expect(completed).toBeInvalid();
      expect(completed).toHaveAccessibleDescription(
        'La fecha de fin no puede ser anterior a la de inicio.',
      );
      expect(screen.getByLabelText('Minutos')).toBeInvalid();
      expect(screen.getByLabelText('Empecé el')).toBeValid();
      expect(screen.getByLabelText('Horas')).toBeValid();
    });

    it('leave the other fields without a description', () => {
      render(<PlayedFields {...fields({ errors: { hours: 'Escribe un número entero.' } })} />);
      expect(screen.getByLabelText('Minutos')).not.toHaveAttribute('aria-describedby');
    });
  });
});
