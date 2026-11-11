import { fireEvent, render, screen } from '@testing-library/react';
import { EditActions } from './EditActions';

function setup(props: Partial<Parameters<typeof EditActions>[0]> = {}) {
  const onSave = vi.fn();
  const onDiscard = vi.fn();
  render(
    <EditActions
      saving={false}
      saveFailed={false}
      onSave={onSave}
      onDiscard={onDiscard}
      {...props}
    />,
  );
  return { onSave, onDiscard };
}

describe('EditActions', () => {
  it('has "Guardar entrada" and "Descartar"', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Guardar entrada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
  });

  it('saves and discards when they are pressed', () => {
    const { onSave, onDiscard } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  describe('while saving', () => {
    it('says so on the button, which stays focusable but ignores presses', () => {
      const { onSave } = setup({ saving: true });
      const button = screen.getByRole('button', { name: 'Guardando…' });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toBeDisabled();
      fireEvent.click(button);
      fireEvent.click(button);
      expect(onSave).not.toHaveBeenCalled();
    });

    it('does not offer "Guardar entrada" again', () => {
      setup({ saving: true });
      expect(screen.queryByRole('button', { name: 'Guardar entrada' })).not.toBeInTheDocument();
    });
  });

  describe('the error', () => {
    it('is announced as an alert when the save failed', () => {
      setup({ saveFailed: true });
      expect(screen.getByRole('alert')).toHaveTextContent(
        'No se pudo guardar. Inténtalo de nuevo.',
      );
    });

    it('is not there otherwise', () => {
      setup();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('leaves the buttons working so the player can try again', () => {
      const { onSave } = setup({ saveFailed: true });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
      expect(onSave).toHaveBeenCalledTimes(1);
    });
  });
});
