import { screen, within } from '@testing-library/react';
import { renderView } from '@/test/renderRoutes';
import { ProfilePage } from './ProfilePage';

describe('Profile', () => {
  it('shows the player, their numbers and the language, and nothing about sample data', async () => {
    renderView(<ProfilePage />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Alex' })).toBeInTheDocument();
    const stats = await screen.findByRole('region', { name: 'Tus números' });
    expect(within(stats).getByText('Juegos registrados')).toBeInTheDocument();
    expect(await screen.findByRole('group', { name: 'Idioma de la app' })).toBeInTheDocument();

    expect(screen.queryByRole('heading', { name: 'Datos de ejemplo' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Restaurar datos de ejemplo' }),
    ).not.toBeInTheDocument();
  });
});
