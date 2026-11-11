import { fireEvent, render, screen, within } from '@testing-library/react';
import { emptyDraft, type DraftErrors, type EntryDraft } from '@/lib/entryDraft';
import { EditSecondPage } from './EditSecondPage';

function setup(
  props: {
    draft?: EntryDraft;
    errors?: DraftErrors;
    showTitle?: boolean;
  } = {},
) {
  const onChange = vi.fn();
  render(
    <EditSecondPage
      draft={props.draft ?? emptyDraft()}
      errors={props.errors ?? {}}
      today="2026-11-09"
      title="Hades"
      showTitle={props.showTitle}
      onChange={onChange}
    />,
  );
  return { onChange };
}

describe('EditSecondPage', () => {
  it('is the second page of the game', () => {
    setup();
    expect(screen.getByRole('region', { name: 'Segunda página de Hades' })).toBeInTheDocument();
  });

  it('has every field of the page', () => {
    setup();
    expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
    expect(screen.getByLabelText('Empecé el')).toBeInTheDocument();
    expect(screen.getByLabelText('Terminé el')).toBeInTheDocument();
    expect(screen.getByLabelText('Horas')).toBeInTheDocument();
    expect(screen.getByLabelText('Minutos')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '¿Qué te gustó?' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '¿Qué no te gustó?' })).toBeInTheDocument();
  });

  it('starts with no status chosen', () => {
    setup();
    expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('');
  });

  it('has a group of stars for each of the four categories', () => {
    setup();
    for (const name of ['Gameplay', 'Historia', 'Música', 'Gráficos']) {
      const group = screen.getByRole('group', { name });
      expect(within(group).getAllByRole('radio')).toHaveLength(5);
    }
  });

  it('lays the four categories out in two columns, each one inside its own cell', () => {
    setup({ draft: { ...emptyDraft(), categoryRatings: { music: 5, story: 3 } } });
    const grid = screen.getByRole('group', { name: 'Gameplay' }).parentElement!;
    expect(grid).toHaveClass('grid-cols-2');
    expect(grid.children).toHaveLength(4);
    for (const name of ['Música', 'Historia']) {
      const group = screen.getByRole('group', { name });
      expect(group.parentElement).toBe(grid);
      expect(within(group).getByRole('button', { name: 'Quitar valoración' })).toBeInTheDocument();
    }
  });

  it('stops the dates at today', () => {
    setup();
    expect(screen.getByLabelText('Empecé el')).toHaveAttribute('max', '2026-11-09');
  });

  describe('the values come from the draft', () => {
    const draft: EntryDraft = {
      ...emptyDraft(),
      status: 'on_hold',
      likedText: 'La música.',
      dislikedText: 'El final.',
      categoryRatings: { music: 5, story: 2 },
      startedAt: '2026-09-02',
      completedAt: '2026-09-30',
      hours: '73',
      minutes: '5',
    };

    it('shows them all', () => {
      setup({ draft });
      expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('on_hold');
      expect(screen.getByRole('textbox', { name: '¿Qué te gustó?' })).toHaveValue('La música.');
      expect(screen.getByRole('textbox', { name: '¿Qué no te gustó?' })).toHaveValue('El final.');
      expect(screen.getByLabelText('Empecé el')).toHaveValue('2026-09-02');
      expect(screen.getByLabelText('Terminé el')).toHaveValue('2026-09-30');
      expect(screen.getByLabelText('Horas')).toHaveValue(73);
      expect(screen.getByLabelText('Minutos')).toHaveValue(5);
      const music = screen.getByRole('group', { name: 'Música' });
      expect(within(music).getByRole('radio', { name: '5 de 5 estrellas' })).toBeChecked();
      const story = screen.getByRole('group', { name: 'Historia' });
      expect(within(story).getByRole('radio', { name: '2 de 5 estrellas' })).toBeChecked();
      const graphics = screen.getByRole('group', { name: 'Gráficos' });
      expect(within(graphics).queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    });
  });

  describe('changes', () => {
    it.each([
      ['Empecé el', 'startedAt', '2026-05-05'],
      ['Terminé el', 'completedAt', '2026-06-06'],
      ['Horas', 'hours', '12'],
      ['Minutos', 'minutes', '30'],
    ] as const)('in %s are reported with the name of the field', (label, field, value) => {
      const { onChange } = setup();
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      expect(onChange).toHaveBeenCalledWith(field, value);
    });

    it('in the status, the texts and the categories are reported too', () => {
      const { onChange } = setup({
        draft: { ...emptyDraft(), categoryRatings: { music: 5 } },
      });
      fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
        target: { value: 'playing' },
      });
      expect(onChange).toHaveBeenCalledWith('status', 'playing');

      fireEvent.change(screen.getByRole('textbox', { name: '¿Qué te gustó?' }), {
        target: { value: 'Todo' },
      });
      expect(onChange).toHaveBeenCalledWith('likedText', 'Todo');

      fireEvent.change(screen.getByRole('textbox', { name: '¿Qué no te gustó?' }), {
        target: { value: 'Nada' },
      });
      expect(onChange).toHaveBeenCalledWith('dislikedText', 'Nada');

      const story = screen.getByRole('group', { name: 'Historia' });
      fireEvent.click(within(story).getByRole('radio', { name: '3 de 5 estrellas' }));
      // The other categories are kept.
      expect(onChange).toHaveBeenCalledWith('categoryRatings', { music: 5, story: 3 });
    });

    it('in a category can be removed, leaving the others', () => {
      const { onChange } = setup({
        draft: { ...emptyDraft(), categoryRatings: { music: 5, story: 3 } },
      });
      const music = screen.getByRole('group', { name: 'Música' });
      fireEvent.click(within(music).getByRole('button', { name: 'Quitar valoración' }));
      expect(onChange).toHaveBeenCalledWith('categoryRatings', { story: 3 });
    });
  });

  describe('errors', () => {
    const errors: DraftErrors = {
      status: { key: 'book.errors.statusRequired' },
      completedAt: { key: 'book.errors.completedBeforeStarted' },
      hours: { key: 'book.errors.invalidHours' },
      likedText: { key: 'book.errors.textTooLong', params: { max: 2000 } },
    };

    it('are tied to their own field', () => {
      setup({ errors });
      const status = screen.getByRole('combobox', { name: 'Estado' });
      expect(status).toBeInvalid();
      expect(status).toHaveAccessibleDescription('Elige un estado.');
      expect(screen.getByLabelText('Terminé el')).toHaveAccessibleDescription(
        'La fecha de fin no puede ser anterior a la de inicio.',
      );
      expect(screen.getByLabelText('Horas')).toBeInvalid();
      expect(screen.getByRole('textbox', { name: '¿Qué te gustó?' })).toBeInvalid();
    });

    it('leave the other fields valid', () => {
      setup({ errors });
      expect(screen.getByLabelText('Minutos')).toBeValid();
      expect(screen.getByLabelText('Empecé el')).toBeValid();
      expect(screen.getByRole('textbox', { name: '¿Qué no te gustó?' })).toBeValid();
    });
  });

  describe('the running head', () => {
    it('is printed with the name of the game when asked', () => {
      setup({ showTitle: true });
      expect(screen.getByText('Hades')).toBeInTheDocument();
    });

    it('is left out otherwise', () => {
      setup();
      expect(screen.queryByText('Hades')).not.toBeInTheDocument();
    });
  });
});
