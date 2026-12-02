import { screen, within } from '@testing-library/react';
import { renderRoutes } from '@/test/renderRoutes';
import { routes } from '../routes';

describe('the foot of the app (012 CA 29)', () => {
  it.each(['/', '/journal', '/collection', '/profile', '/nothing-here'])(
    'says where the game data comes from on %s',
    async (address) => {
      renderRoutes(routes, { initialEntries: [address] });
      await screen.findByText('Hola, Alex');
      const footer = screen.getByRole('contentinfo');
      expect(footer).toHaveTextContent('Datos de juegos:');
      const link = within(footer).getByRole('link', { name: /IGDB\.com/ });
      expect(link).toHaveAttribute('href', 'https://www.igdb.com');
      expect(link).toHaveAttribute('target', '_blank');
    },
  );
});
