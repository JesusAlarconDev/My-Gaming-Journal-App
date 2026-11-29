import { act, fireEvent, screen } from '@testing-library/react';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { MOCK_PASSWORD } from '@/services/mock/data/users';
import { renderRoutes } from '@/test/renderRoutes';
import { testServices } from '@/test/services';
import { PublicOnly } from './PublicOnly';
import { RequireSession } from './RequireSession';
import { routes } from './routes';

const SIGNED_OUT = { status: 'signedOut' } as const;

function signIn() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: MOCK_PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
}

describe('without a session', () => {
  it('every page leads to the sign-in page, remembering where the player was (CA 14)', async () => {
    const { router } = renderRoutes(
      routes,
      { initialEntries: ['/collection?q=x'] },
      'es',
      SIGNED_OUT,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2Fcollection%3Fq%3Dx');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('after signing in, goes back to that page with its query (CA 14)', async () => {
    const { router } = renderRoutes(
      routes,
      { initialEntries: ['/collection?q=x'] },
      'es',
      SIGNED_OUT,
    );
    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' });
    signIn();
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi colección' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/collection');
    expect(router.state.location.search).toBe('?q=x');
    await screen.findByText('Hola, Alex');
  });

  it('never goes back to another site (CA 14)', async () => {
    const { router } = renderRoutes(
      routes,
      { initialEntries: ['/login?next=%2F%2Fevil.example'] },
      'es',
      SIGNED_OUT,
    );
    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' });
    signIn();
    expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/');
    await screen.findByText('Hola, Alex');
  });

  it('the unknown pages need a session too', async () => {
    const { router } = renderRoutes(routes, { initialEntries: ['/nope'] }, 'es', SIGNED_OUT);
    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' });
    expect(router.state.location.search).toBe('?next=%2Fnope');
  });
});

describe('with a session', () => {
  it.each(['/login', '/register'])('%s leads to the start page', async (path) => {
    const { router } = renderRoutes(routes, { initialEntries: [path] });
    expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/');
    await screen.findByText('Hola, Alex');
  });

  it('/login?next=… leads to that page', async () => {
    const { router } = renderRoutes(routes, { initialEntries: ['/login?next=%2Fprofile'] });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/profile');
    await screen.findByText('Hola, Alex');
  });
});

function Writing() {
  const guard = useUnsavedChangesGuard(true);
  return (
    <div>
      <p>Borrador sin guardar</p>
      {guard.blocked && (
        <div role="alertdialog">
          <button onClick={guard.proceed}>Salir</button>
          <button onClick={guard.reset}>Quedarme</button>
        </div>
      )}
    </div>
  );
}

const guardedRoutes = [
  {
    element: <PublicOnly />,
    children: [{ path: 'login', element: <p>Página de inicio de sesión</p> }],
  },
  { path: '/', element: <RequireSession />, children: [{ path: 'journal', element: <Writing /> }] },
];

describe('when the session expires while a page is open (CA 17)', () => {
  it('goes to the sign-in page with the notice, remembering the page', async () => {
    const { router } = renderRoutes(routes, { initialEntries: ['/collection?q=x'] });
    await screen.findByText('Hola, Alex');
    act(() => testServices.expireSession());
    expect(
      await screen.findByText('Tu sesión ha caducado. Vuelve a iniciar sesión.'),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2Fcollection%3Fq%3Dx');
  });

  it('asks first when there is an unsaved draft, and the draft stays if the player stays', async () => {
    const { router } = renderRoutes(guardedRoutes, { initialEntries: ['/journal'] });
    expect(screen.getByText('Borrador sin guardar')).toBeInTheDocument();
    act(() => testServices.expireSession());
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quedarme' }));
    expect(screen.getByText('Borrador sin guardar')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/journal');
  });

  it('goes to the sign-in page when the player leaves the draft', async () => {
    const { router } = renderRoutes(guardedRoutes, { initialEntries: ['/journal'] });
    act(() => testServices.expireSession());
    fireEvent.click(await screen.findByRole('button', { name: 'Salir' }));
    expect(await screen.findByText('Página de inicio de sesión')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });
});
