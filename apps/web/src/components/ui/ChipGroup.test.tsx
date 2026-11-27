import { fireEvent, render, screen, within } from '@testing-library/react';
import { ChipGroup } from './ChipGroup';

const options = [
  { value: 'all', label: 'Todos' },
  { value: 'playing', label: 'Jugando' },
  { value: 'none', label: 'Sin entrada' },
] as const;

type Value = (typeof options)[number]['value'];

function setup(value: Value = 'all', onChange: (value: Value) => void = () => {}) {
  return render(
    <ChipGroup name="status" legend="Estado" options={options} value={value} onChange={onChange} />,
  );
}

describe('ChipGroup', () => {
  it('is a group named by its legend, with one radio per option', () => {
    setup();
    const group = screen.getByRole('group', { name: 'Estado' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    for (const { label } of options) {
      expect(within(group).getByRole('radio', { name: label })).toBeInTheDocument();
    }
  });

  it('has exactly one option chosen', () => {
    setup('playing');
    expect(screen.getByRole('radio', { name: 'Jugando' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Todos' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Sin entrada' })).not.toBeChecked();
  });

  it('tells the chosen chip apart with a check, not only with colour', () => {
    const { container } = setup('playing');
    const chosen = screen.getByRole('radio', { name: 'Jugando' }).closest('label')!;
    const other = screen.getByRole('radio', { name: 'Todos' }).closest('label')!;
    expect(chosen.querySelector('svg')).toBeInTheDocument();
    expect(other.querySelector('svg')).not.toBeInTheDocument();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    // The icon is decoration: the radio already says it is chosen.
    expect(chosen.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('calls onChange with the value of the chip that is pressed', () => {
    const onChange = vi.fn();
    setup('all', onChange);
    fireEvent.click(screen.getByRole('radio', { name: 'Sin entrada' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('none');
  });

  it('can be pressed by its visible text', () => {
    const onChange = vi.fn();
    setup('all', onChange);
    fireEvent.click(screen.getByText('Jugando'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('playing');
  });

  it('does not call onChange for the chip that is already chosen', () => {
    const onChange = vi.fn();
    setup('playing', onChange);
    fireEvent.click(screen.getByRole('radio', { name: 'Jugando' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shares one name between its radios, so the browser treats them as one group', () => {
    setup();
    const names = screen.getAllByRole('radio').map((radio) => radio.getAttribute('name'));
    expect(new Set(names)).toEqual(new Set(['status']));
  });

  it('keeps two groups apart when their names differ', () => {
    render(
      <>
        <ChipGroup name="a" legend="Uno" options={options} value="all" onChange={() => {}} />
        <ChipGroup name="b" legend="Dos" options={options} value="none" onChange={() => {}} />
      </>,
    );
    const one = screen.getByRole('group', { name: 'Uno' });
    const two = screen.getByRole('group', { name: 'Dos' });
    expect(within(one).getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(within(two).getByRole('radio', { name: 'Sin entrada' })).toBeChecked();
    expect(within(two).getByRole('radio', { name: 'Todos' })).not.toBeChecked();
  });

  it('wraps its chips instead of scrolling', () => {
    setup();
    const row = screen.getAllByRole('radio')[0]!.closest('label')!.parentElement!;
    expect(row).toHaveClass('flex-wrap');
  });

  it('marks the language of a label when it is given', () => {
    render(
      <ChipGroup
        name="language"
        legend="Idioma"
        options={[
          { value: 'es', label: 'Español', lang: 'es' },
          { value: 'en', label: 'English', lang: 'en' },
          { value: 'xx', label: 'Sin idioma' },
        ]}
        value="es"
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('English')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Español')).toHaveAttribute('lang', 'es');
    expect(screen.getByRole('radio', { name: 'English' })).toBeInTheDocument();
    expect(screen.getByText('Sin idioma').tagName).toBe('LABEL');
  });
});
