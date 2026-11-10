import { fireEvent, render, screen, within } from '@testing-library/react';
import { GAME_STATUSES } from '@game-journal/contracts';
import { t } from '@/lib/i18n';
import { StatusSelect } from './StatusSelect';

describe('StatusSelect', () => {
  it('is a select named "Estado"', () => {
    render(<StatusSelect onChange={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Estado' }).tagName).toBe('SELECT');
  });

  it('starts with no status: it asks the player to choose one', () => {
    render(<StatusSelect onChange={vi.fn()} />);
    const select = screen.getByRole('combobox', { name: 'Estado' });
    expect(select).toHaveValue('');
    expect(within(select).getByRole('option', { name: 'Elige un estado' })).toBeInTheDocument();
  });

  it('offers the five statuses after the prompt, in plain Spanish', () => {
    render(<StatusSelect onChange={vi.fn()} />);
    const names = within(screen.getByRole('combobox'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(names).toEqual([
      'Elige un estado',
      ...GAME_STATUSES.map((status) => t(`status.${status}`)),
    ]);
    expect(names).toHaveLength(6);
  });

  it.each(GAME_STATUSES)('reports %s when the player chooses it', (status) => {
    const onChange = vi.fn();
    render(<StatusSelect onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: status } });
    expect(onChange).toHaveBeenCalledWith(status);
  });

  it('shows the status it is given', () => {
    render(<StatusSelect value="on_hold" onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toHaveValue('on_hold');
    expect(screen.getByRole('option', { name: 'En pausa', selected: true })).toBeInTheDocument();
  });

  it('reports no status when the prompt is chosen again', () => {
    const onChange = vi.fn();
    render(<StatusSelect value="playing" onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('shows an error under the field, marks it invalid and reads it with the field', () => {
    render(<StatusSelect onChange={vi.fn()} error="Elige un estado." />);
    const select = screen.getByRole('combobox');
    expect(select).toBeInvalid();
    expect(select).toHaveAccessibleDescription('Elige un estado.');
  });

  it('is valid and has no description when there is no error', () => {
    render(<StatusSelect onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toBeValid();
    expect(screen.getByRole('combobox')).not.toHaveAttribute('aria-describedby');
  });
});
