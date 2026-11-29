import { fireEvent, screen, waitFor } from '@testing-library/react';
import { routes } from '@/app/routes';
import { ServiceError, services } from '@/services';
import { MOCK_PASSWORD } from '@/services/mock/data/users';
import { renderRoutes } from '@/test/renderRoutes';

const SIGNED_OUT = { status: 'signedOut' } as const;

function openLogin(entry: string | { pathname: string; state?: unknown } = '/login') {
  const result = renderRoutes(routes, { initialEntries: [entry] }, 'es', SIGNED_OUT);
  return result;
}

const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Contraseña');
const submit = () => screen.getByRole('button', { name: /Iniciar sesión|Entrando…/ });

function fill(values: { email?: string; password?: string }) {
  if (values.email !== undefined) fireEvent.change(email(), { target: { value: values.email } });
  if (values.password !== undefined) {
    fireEvent.change(password(), { target: { value: values.password } });
  }
}

afterEach(() => vi.restoreAllMocks());

describe('LoginPage', () => {
  it('has one h1, its title, and fields a password manager can fill (CA 20)', async () => {
    openLogin();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Iniciar sesión');
    expect(document.title).toBe('Iniciar sesión · Game Journal');
    expect(email()).toHaveAttribute('type', 'email');
    expect(email()).toHaveAttribute('autocomplete', 'email');
    expect(password()).toHaveAttribute('type', 'password');
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crear una cuenta' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('says what is missing and puts the focus on the first field to fix (CA 20)', async () => {
    const login = vi.spyOn(services.auth, 'login');
    openLogin();
    fireEvent.click(submit());
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(email()).toHaveAccessibleDescription('Este campo es obligatorio.');
    expect(password()).toHaveAccessibleDescription('Este campo es obligatorio.');
    expect(email()).toHaveFocus();
    fill({ email: 'alex' });
    fireEvent.click(submit());
    expect(email()).toHaveAccessibleDescription('Escribe un email válido.');
    expect(login).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid_credentials', 'El email o la contraseña no son correctos.'],
    ['rate_limited', 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.'],
    ['network', 'No se puede conectar con el servidor. Inténtalo de nuevo más tarde.'],
  ] as const)(
    'says %s in an alert, keeps what was written and focuses the password',
    async (code, message) => {
      vi.spyOn(services.auth, 'login').mockRejectedValue(new ServiceError(code, 'x'));
      openLogin();
      fill({ email: 'alex@example.com', password: 'Wrong-pass-1' });
      fireEvent.click(submit());
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(email()).toHaveValue('alex@example.com');
      expect(password()).toHaveValue('Wrong-pass-1');
      expect(password()).toHaveFocus();
      expect(submit()).toBeEnabled();
    },
  );

  it('says it is signing in and cannot be sent twice meanwhile', async () => {
    let finish!: () => void;
    vi.spyOn(services.auth, 'login').mockReturnValue(
      new Promise((_resolve, reject) => {
        finish = () => reject(new ServiceError('invalid_credentials', 'x'));
      }),
    );
    openLogin();
    fill({ email: 'alex@example.com', password: 'x' });
    fireEvent.click(submit());
    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
  });

  it('signs in and goes where the player was heading (CA 14)', async () => {
    const { router } = openLogin('/login?next=%2Fprofile');
    fill({ email: ' Alex@Example.com ', password: MOCK_PASSWORD });
    fireEvent.click(submit());
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/profile');
    await screen.findByText('Hola, Alex');
  });

  it('keeps where to go in the link to sign up', () => {
    openLogin('/login?next=%2Fprofile');
    expect(screen.getByRole('link', { name: 'Crear una cuenta' })).toHaveAttribute(
      'href',
      '/register?next=%2Fprofile',
    );
  });

  it('says the session expired when that is why it opened (CA 17)', () => {
    openLogin({ pathname: '/login', state: { sessionExpired: true } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Tu sesión ha caducado. Vuelve a iniciar sesión.',
    );
  });

  it('says nothing about the session otherwise', () => {
    openLogin();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('is in English when the browser is, before signing in (CA 21)', async () => {
    renderRoutes(routes, { initialEntries: ['/login'] }, 'en', SIGNED_OUT);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in');
    await waitFor(() => expect(document.title).toBe('Sign in · Game Journal'));
  });
});
