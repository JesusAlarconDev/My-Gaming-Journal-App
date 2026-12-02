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

const accountCard = () => screen.getByRole('region', { name: 'Cuenta' });
const passwordCard = () => screen.getByRole('region', { name: 'Contraseña' });
const toggle = () => within(passwordCard()).getByRole('button', { name: 'Cambiar contraseña' });

function openPasswordForm() {
  fireEvent.click(toggle());
  return within(passwordCard());
}

function fillPasswords(current: string, next: string, again = next) {
  const card = within(passwordCard());
  fireEvent.change(card.getByLabelText('Contraseña actual'), { target: { value: current } });
  fireEvent.change(card.getByLabelText('Contraseña nueva'), { target: { value: next } });
  fireEvent.change(card.getByLabelText('Repite la contraseña nueva'), { target: { value: again } });
  fireEvent.click(card.getByRole('button', { name: 'Guardar contraseña' }));
}

afterEach(() => vi.restoreAllMocks());

describe('Profile: the account card (CA 19, CA 28)', () => {
  it('shows the email of the account, and no way to sign out of only this browser', async () => {
    await openProfile();
    expect(within(accountCard()).getByText('alex@example.com')).toBeInTheDocument();
    expect(
      within(accountCard()).queryByRole('button', { name: 'Cerrar sesión' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Contraseña' })).not.toBe(accountCard());
  });

  it('asks before signing out everywhere, and cancelling does nothing', async () => {
    const logoutAll = vi.spyOn(services.auth, 'logoutAll');
    await openProfile();
    fireEvent.click(
      within(accountCard()).getByRole('button', { name: 'Cerrar todas las sesiones' }),
    );
    const dialog = await screen.findByRole('dialog', { name: '¿Cerrar todas las sesiones?' });
    expect(dialog).toHaveTextContent(
      'Se cerrará la sesión en todos tus dispositivos, también en este.',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(logoutAll).not.toHaveBeenCalled();
  });

  it('signs out everywhere once confirmed and goes to the sign-in page, with nothing left', async () => {
    const { router } = await openProfile();
    fireEvent.click(
      within(accountCard()).getByRole('button', { name: 'Cerrar todas las sesiones' }),
    );
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar todas' }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('alex@example.com')).not.toBeInTheDocument();
  });

  it('says so when signing out everywhere fails, and stays signed in', async () => {
    vi.spyOn(services.auth, 'logoutAll').mockRejectedValue(new ServiceError('network', 'x'));
    await openProfile();
    fireEvent.click(
      within(accountCard()).getByRole('button', { name: 'Cerrar todas las sesiones' }),
    );
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar todas' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cerrar las sesiones. Inténtalo de nuevo más tarde.',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeInTheDocument();
  });
});

describe('Profile: the password card (CA 19, CA 20, CA 28)', () => {
  it('keeps the form folded until the player asks for it', async () => {
    await openProfile();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(within(passwordCard()).queryByLabelText('Contraseña actual')).not.toBeInTheDocument();

    const card = openPasswordForm();
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(toggle()).toHaveAttribute(
      'aria-controls',
      card.getByLabelText('Contraseña actual').closest('form')!.id,
    );
    const next = card.getByLabelText('Contraseña nueva');
    expect(next).toHaveAttribute('autocomplete', 'new-password');
    expect(next).toHaveAccessibleDescription(
      'Mínimo 12 caracteres, con mayúscula, minúscula y un símbolo.',
    );
    expect(card.getByLabelText('Contraseña actual')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
  });

  it('Cancelar folds it, empties it and gives the focus back to the button', async () => {
    await openProfile();
    const card = openPasswordForm();
    fireEvent.change(card.getByLabelText('Contraseña actual'), { target: { value: 'typed' } });
    fireEvent.click(card.getByRole('button', { name: 'Cancelar' }));
    expect(within(passwordCard()).queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
    expect(toggle()).toHaveFocus();
    openPasswordForm();
    expect(within(passwordCard()).getByLabelText('Contraseña actual')).toHaveValue('');
  });

  it('says when the two new passwords differ, and sends nothing', async () => {
    const change = vi.spyOn(services.auth, 'changePassword');
    await openProfile();
    openPasswordForm();
    fillPasswords(MOCK_PASSWORD, 'Another-pass-1', 'Another-pass-2');
    const again = within(passwordCard()).getByLabelText('Repite la contraseña nueva');
    expect(again).toHaveAccessibleDescription('Las contraseñas no coinciden.');
    expect(again).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
  });

  it('says when the current password is wrong, and focuses it', async () => {
    await openProfile();
    openPasswordForm();
    fillPasswords('Wrong-pass-1', 'Another-pass-1');
    expect(await within(passwordCard()).findByRole('alert')).toHaveTextContent(
      'El email o la contraseña no son correctos.',
    );
    expect(within(passwordCard()).getByLabelText('Contraseña actual')).toHaveFocus();
  });

  it('changes it, folds the form, says so and gives the focus back to the button', async () => {
    const change = vi.spyOn(services.auth, 'changePassword');
    await openProfile();
    openPasswordForm();
    fillPasswords(MOCK_PASSWORD, 'Another-pass-1');
    expect(
      await within(passwordCard()).findByText(
        'Contraseña cambiada. Las demás sesiones se han cerrado.',
      ),
    ).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith({
      currentPassword: MOCK_PASSWORD,
      newPassword: 'Another-pass-1',
    });
    expect(within(passwordCard()).queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
    await waitFor(() => expect(toggle()).toHaveFocus());
    expect(screen.getByRole('heading', { level: 1, name: 'Mi perfil' })).toBeInTheDocument();
  });
});
