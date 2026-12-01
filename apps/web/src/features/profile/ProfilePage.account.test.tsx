import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { routes } from '@/app/routes';
import { ServiceError, services } from '@/services';
import { MOCK_PASSWORD } from '@/services/mock/data/users';
import { renderRoutes } from '@/test/renderRoutes';

async function openProfile() {
  const result = renderRoutes(routes, { initialEntries: ['/profile'] });
  await screen.findByText('Hola, Alex');
  return result;
}

const account = () => screen.getByRole('region', { name: 'Cuenta' });
const passwordForm = () =>
  within(account()).getByRole('heading', { level: 3, name: 'Cambiar contraseña' }).closest('form')!;

function fillPasswords(current: string, next: string, again = next) {
  const form = within(passwordForm());
  fireEvent.change(form.getByLabelText('Contraseña actual'), { target: { value: current } });
  fireEvent.change(form.getByLabelText('Contraseña nueva'), { target: { value: next } });
  fireEvent.change(form.getByLabelText('Repite la contraseña nueva'), { target: { value: again } });
  fireEvent.click(form.getByRole('button', { name: 'Cambiar contraseña' }));
}

afterEach(() => vi.restoreAllMocks());

describe('Profile: the account (CA 19)', () => {
  it('shows the email of the account', async () => {
    await openProfile();
    expect(within(account()).getByText('alex@example.com')).toBeInTheDocument();
  });

  it('signs out and goes to the sign-in page, with nothing of the player left', async () => {
    const { router } = await openProfile();
    fireEvent.click(within(account()).getByRole('button', { name: 'Cerrar sesión' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('Hola, Alex')).not.toBeInTheDocument();
    expect(screen.queryByText('alex@example.com')).not.toBeInTheDocument();
  });

  it('asks before signing out everywhere, and cancelling does nothing', async () => {
    const logoutAll = vi.spyOn(services.auth, 'logoutAll');
    await openProfile();
    fireEvent.click(within(account()).getByRole('button', { name: 'Cerrar todas las sesiones' }));
    const dialog = await screen.findByRole('dialog', { name: '¿Cerrar todas las sesiones?' });
    expect(dialog).toHaveTextContent(
      'Se cerrará la sesión en todos tus dispositivos, también en este.',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(logoutAll).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeInTheDocument();
  });

  it('signs out everywhere once confirmed and goes to the sign-in page', async () => {
    const { router } = await openProfile();
    fireEvent.click(within(account()).getByRole('button', { name: 'Cerrar todas las sesiones' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar todas' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('says so when signing out everywhere fails, and stays signed in', async () => {
    vi.spyOn(services.auth, 'logoutAll').mockRejectedValue(new ServiceError('network', 'x'));
    await openProfile();
    fireEvent.click(within(account()).getByRole('button', { name: 'Cerrar todas las sesiones' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar todas' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cerrar las sesiones. Inténtalo de nuevo más tarde.',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeInTheDocument();
  });
});

describe('Profile: changing the password (CA 19, CA 20)', () => {
  it('shows the requirements of the new password with the field', async () => {
    await openProfile();
    const field = within(passwordForm()).getByLabelText('Contraseña nueva');
    expect(field).toHaveAttribute('autocomplete', 'new-password');
    expect(field).toHaveAccessibleDescription(
      expect.stringContaining('Al menos 12 caracteres (pendiente)'),
    );
    expect(within(passwordForm()).getByLabelText('Contraseña actual')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
  });

  it('says when the two new passwords differ, and sends nothing', async () => {
    const change = vi.spyOn(services.auth, 'changePassword');
    await openProfile();
    fillPasswords(MOCK_PASSWORD, 'Another-pass-1', 'Another-pass-2');
    const again = within(passwordForm()).getByLabelText('Repite la contraseña nueva');
    expect(again).toHaveAccessibleDescription('Las contraseñas no coinciden.');
    expect(again).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
  });

  it('says when the current password is wrong, and focuses it', async () => {
    await openProfile();
    fillPasswords('Wrong-pass-1', 'Another-pass-1');
    expect(await within(passwordForm()).findByRole('alert')).toHaveTextContent(
      'El email o la contraseña no son correctos.',
    );
    expect(within(passwordForm()).getByLabelText('Contraseña actual')).toHaveFocus();
  });

  it('changes it, says so and empties the fields', async () => {
    const change = vi.spyOn(services.auth, 'changePassword');
    await openProfile();
    fillPasswords(MOCK_PASSWORD, 'Another-pass-1');
    expect(
      await within(passwordForm()).findByText(
        'Contraseña cambiada. Las demás sesiones se han cerrado.',
      ),
    ).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith({
      currentPassword: MOCK_PASSWORD,
      newPassword: 'Another-pass-1',
    });
    for (const label of ['Contraseña actual', 'Contraseña nueva', 'Repite la contraseña nueva']) {
      expect(within(passwordForm()).getByLabelText(label)).toHaveValue('');
    }
    expect(screen.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeInTheDocument();
  });
});
