import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { renderView } from '@/test/renderRoutes';
import { ProfilePage } from './ProfilePage';

afterEach(() => {
  vi.restoreAllMocks();
});

const registered = async () => {
  const section = await screen.findByRole('region', { name: 'Tus números' });
  return within(section).getByText('Juegos registrados').closest('div')!.querySelector('dd')!
    .textContent;
};
const restoreButton = () => screen.getByRole('button', { name: 'Restaurar datos de ejemplo' });

/** Writes an entry the way the book does, so the profile has something to restore. */
async function writeAnEntry(fast: ReturnType<typeof useFastServices>['fast']) {
  await fast.journal.createEntry({ gameId: 'game-elden-ring', status: 'playing', rating: 5 });
}

describe('Profile: sample data', () => {
  it('has a section "Datos de ejemplo" with what it does and its button', async () => {
    useFastServices();
    renderView(<ProfilePage />);
    const section = await screen.findByRole('region', { name: 'Datos de ejemplo' });
    expect(within(section).getByText(/Se borrará lo que hayas creado o editado/)).toBeVisible();
    expect(
      within(section).getByRole('button', { name: 'Restaurar datos de ejemplo' }),
    ).toBeVisible();
  });

  it('asks first, and cancelling changes nothing', async () => {
    const { fast } = useFastServices();
    await writeAnEntry(fast);
    const reset = vi.spyOn(services.sandbox, 'resetSampleData');
    renderView(<ProfilePage />);
    expect(await registered()).toBe('7');

    restoreButton().focus(); // A real click focuses the button; `fireEvent` does not.
    fireEvent.click(restoreButton());
    const question = screen.getByRole('dialog', { name: '¿Restaurar los datos de ejemplo?' });
    expect(question).toHaveAccessibleDescription(
      'Se perderán las entradas y los juegos que hayas creado o editado, y volverán los juegos y las entradas de ejemplo que hayas eliminado.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
    expect(await registered()).toBe('7');
    expect(restoreButton()).toHaveFocus();
  });

  it('puts the focus on the safe choice of the question', async () => {
    useFastServices();
    renderView(<ProfilePage />);
    await registered();
    fireEvent.click(restoreButton());
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('restores the sample data when confirmed, and the numbers go back to the sample ones', async () => {
    const { fast } = useFastServices();
    await writeAnEntry(fast);
    renderView(<ProfilePage />);
    expect(await registered()).toBe('7');

    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));

    await waitFor(async () => expect(await registered()).toBe('6'));
    expect(await fast.journal.listEntries()).toHaveLength(6);
    expect(screen.getByText('Datos de ejemplo restaurados.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('brings back the sample games and entries that were removed, and the stats follow', async () => {
    const { fast } = useFastServices();
    await fast.games.deleteGame('game-hades'); // A sample game with an entry.
    await fast.journal.deleteEntry('entry-4'); // Another sample entry, on its own.
    await fast.games.deleteGame('game-elden-ring'); // A sample game without one.
    renderView(<ProfilePage />);
    expect(await registered()).toBe('4');

    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));

    await waitFor(async () => expect(await registered()).toBe('6'));
    expect(await fast.journal.listEntries()).toHaveLength(6);
    expect(await fast.games.listGames()).toHaveLength(19);
    expect(await fast.games.getGame('game-hades')).toBeDefined();
    expect(await fast.games.getGame('game-elden-ring')).toBeDefined();
  });

  it('leaves nothing to undo once the sample data is restored', async () => {
    const { fast } = useFastServices();
    await fast.journal.deleteEntry('entry-3');
    renderView(<ProfilePage />);
    await registered();

    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
    await screen.findByText('Datos de ejemplo restaurados.');

    await expect(fast.journal.restoreEntry('entry-3')).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('says so when the data could not be restored, and keeps what there was', async () => {
    const { fast } = useFastServices();
    await writeAnEntry(fast);
    vi.spyOn(services.sandbox, 'resetSampleData').mockRejectedValueOnce(new Error('boom'));
    renderView(<ProfilePage />);
    expect(await registered()).toBe('7');

    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron restaurar los datos de ejemplo.',
    );
    expect(screen.queryByText('Datos de ejemplo restaurados.')).not.toBeInTheDocument();
    expect(await registered()).toBe('7');
  });

  it('can be tried again after an error', async () => {
    useFastServices();
    vi.spyOn(services.sandbox, 'resetSampleData').mockRejectedValueOnce(new Error('boom'));
    renderView(<ProfilePage />);
    await registered();
    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
    await screen.findByRole('alert');

    fireEvent.click(restoreButton());
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
    expect(await screen.findByText('Datos de ejemplo restaurados.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
