import { fireEvent, screen, waitFor } from '@testing-library/react';
import { routes } from '@/app/routes';
import { renderRoutes } from '@/test/renderRoutes';

async function openApp(path = '/') {
  const result = renderRoutes(routes, { initialEntries: [path] });
  await screen.findByText('Hola, Alex');
  return result;
}

const menuButton = () => screen.getByRole('button', { name: 'Hola, Alex' });
const menu = () => screen.queryByRole('menu', { name: 'Menú de la cuenta' });
const item = (name: string) => screen.getByRole('menuitem', { name });

describe('AccountMenu (CA 27)', () => {
  it('is the greeting of the header, closed at first', async () => {
    await openApp();
    expect(menuButton()).toHaveAttribute('aria-haspopup', 'menu');
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(menu()).not.toBeInTheDocument();
  });

  it('opens with a click, with the focus on its first option, and closes with another', async () => {
    await openApp();
    fireEvent.click(menuButton());
    expect(menu()).toBeInTheDocument();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(item('Mi perfil')).toHaveFocus());
    fireEvent.click(menuButton());
    expect(menu()).not.toBeInTheDocument();
  });

  it('opens with the down arrow, moves with the arrows and closes with Escape', async () => {
    await openApp();
    fireEvent.keyDown(menuButton(), { key: 'ArrowDown' });
    await waitFor(() => expect(item('Mi perfil')).toHaveFocus());
    fireEvent.keyDown(menu()!, { key: 'ArrowDown' });
    expect(item('Cerrar sesión')).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: 'ArrowDown' });
    expect(item('Mi perfil')).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: 'End' });
    expect(item('Cerrar sesión')).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: 'Escape' });
    expect(menu()).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();
  });

  it('closes with a click outside', async () => {
    await openApp();
    fireEvent.click(menuButton());
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(menu()).not.toBeInTheDocument());
  });

  it('"Mi perfil" goes to the profile', async () => {
    const { router } = await openApp('/collection');
    fireEvent.click(menuButton());
    fireEvent.click(item('Mi perfil'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi perfil' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/profile');
    expect(menu()).not.toBeInTheDocument();
  });

  it('"Cerrar sesión" signs out and goes to the sign-in page', async () => {
    const { router } = await openApp();
    fireEvent.click(menuButton());
    fireEvent.click(item('Cerrar sesión'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('Hola, Alex')).not.toBeInTheDocument();
  });
});
