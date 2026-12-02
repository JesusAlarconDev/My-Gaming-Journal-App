import { fireEvent, screen, within } from '@testing-library/react';
import { routes } from '@/app/routes';
import { ServiceError, services } from '@/services';
import { renderRoutes } from '@/test/renderRoutes';

const SIGNED_OUT = { status: 'signedOut' } as const;

const openRegister = (path = '/register') =>
  renderRoutes(routes, { initialEntries: [path] }, 'es', SIGNED_OUT);

const name = () => screen.getByLabelText('Nombre');
const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Contraseña');
const submit = () => screen.getByRole('button', { name: /Crear cuenta|Creando cuenta…/ });

function fill(values: { name?: string; email?: string; password?: string }) {
  if (values.name !== undefined) fireEvent.change(name(), { target: { value: values.name } });
  if (values.email !== undefined) fireEvent.change(email(), { target: { value: values.email } });
  if (values.password !== undefined) {
    fireEvent.change(password(), { target: { value: values.password } });
  }
}

const rules = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

afterEach(() => vi.restoreAllMocks());

describe('RegisterPage', () => {
  it('has one h1, its title and the right autocomplete for each field (CA 20)', () => {
    openRegister();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Crear una cuenta');
    expect(document.title).toBe('Crear una cuenta · Game Journal');
    expect(name()).toHaveAttribute('autocomplete', 'name');
    expect(email()).toHaveAttribute('autocomplete', 'email');
    expect(password()).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });

  it('sums up the password rules, then marks them as the player types, read with the field (CA 26)', () => {
    openRegister();
    expect(password()).toHaveAccessibleDescription(
      'Mínimo 12 caracteres, con mayúscula, minúscula y un símbolo.',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fill({ password: 'cozy-journal' });
    expect(password()).toHaveAccessibleDescription(
      expect.stringContaining('Al menos 12 caracteres (cumplido)'),
    );
    expect(rules()).toEqual([
      'Al menos 12 caracteres (cumplido)',
      'Una letra mayúscula (pendiente)',
      'Una letra minúscula (cumplido)',
      'Un símbolo (por ejemplo ! # €) (cumplido)',
    ]);
  });

  it('checks every field before sending and focuses the first one to fix', () => {
    const register = vi.spyOn(services.auth, 'register');
    openRegister();
    fill({ email: 'alex', password: 'cozy-journal' });
    fireEvent.click(submit());
    expect(name()).toHaveAccessibleDescription(
      'Así te saludará tu diario. Este campo es obligatorio.',
    );
    expect(email()).toHaveAccessibleDescription('Escribe un email válido.');
    expect(password()).toHaveAccessibleDescription(
      expect.stringContaining('La contraseña no cumple todos los requisitos.'),
    );
    expect(name()).toHaveFocus();
    expect(register).not.toHaveBeenCalled();
  });

  it('says when the email already has an account (CA 1)', async () => {
    openRegister();
    fill({ name: 'Alex', email: 'alex@example.com', password: 'Cozy-journal' });
    fireEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe una cuenta con ese email.',
    );
    expect(email()).toHaveFocus();
    expect(email()).toHaveValue('alex@example.com');
  });

  it('puts the problems the API names on their fields', async () => {
    vi.spyOn(services.auth, 'register').mockRejectedValue(
      new ServiceError('invalid', 'x', [{ field: 'email', message: 'The email is not valid' }]),
    );
    openRegister();
    fill({ name: 'Alex', email: 'odd@example.com', password: 'Cozy-journal' });
    fireEvent.click(submit());
    await screen.findByText('Escribe un email válido.');
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(email()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('creates the account, signs in and goes to the start page (CA 1)', async () => {
    const { router } = openRegister();
    fill({ name: 'Robin', email: 'robin@example.com', password: 'Cozy-journal' });
    fireEvent.click(submit());
    expect(screen.getByRole('button', { name: 'Creando cuenta…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/');
    await screen.findByText('Hola, Alex');
  });
});
