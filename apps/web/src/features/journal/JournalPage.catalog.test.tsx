import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { ServiceError } from '@/services/errors';
import { openToFirstEntry } from '@/test/book';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { CollectionPage } from '../collection/CollectionPage';
import { JournalPage } from './JournalPage';

const pages = { journal: <JournalPage />, collection: <CollectionPage /> };
const SILKSONG = /^Hollow Knight: Silksong/;
const NOTE = 'Se añadirá a tu colección al guardar la entrada.';

const search = () => screen.getByRole('combobox', { name: 'Juego' });
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });
const group = (name: string) => within(screen.getByRole('group', { name }));
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar entrada' }));
// The book shows one page at a time in tests: the status is on the second one.
const choosePlayingOnSecondPage = () => {
  fireEvent.click(screen.getByRole('button', { name: /siguiente$/ }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), {
    target: { value: 'playing' },
  });
};
const titles = async () => (await services.games.listGames()).map((game) => game.title);

/** Opens the journal on the page of a new entry. */
async function startNew() {
  renderApp(pages, '/journal');
  await screen.findByRole('button', { name: /Abrir el diario/ });
  openToFirstEntry();
  fireEvent.click(
    screen
      .getAllByRole('button', { name: 'Nueva entrada' })
      .find((button) => !button.closest('.book-page'))!,
  );
  await screen.findByRole('combobox', { name: 'Juego' });
}

/** Chooses the catalogue game the player does not have. */
async function chooseSilksong() {
  type('hollow');
  fireEvent.click(await screen.findByRole('option', { name: SILKSONG }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Journal: games of the catalogue in a new entry (012 CA 22, CA 23, CA 25, CA 26)', () => {
  it('offers the collection first and then the catalogue, saying which is which', async () => {
    useFastServices();
    await startNew();
    type('hollow');
    await screen.findByRole('option', { name: SILKSONG });

    expect(group('En tu colección').getByRole('option')).toHaveTextContent('Hollow Knight');
    const fromCatalog = group('Del catálogo').getByRole('option');
    expect(fromCatalog).toHaveTextContent('Hollow Knight: Silksong (2025)');
    expect(fromCatalog).toHaveTextContent('Se añadirá a tu colección');
    expect(screen.getByRole('option', { name: /como juego nuevo/ })).toBeVisible();
  });

  it('adds the game only when the entry is saved', async () => {
    useFastServices();
    await startNew();
    await chooseSilksong();

    expect(screen.getByText(NOTE)).toBeVisible();
    expect(await titles()).not.toContain('Hollow Knight: Silksong');

    choosePlayingOnSecondPage();
    save();
    await screen.findByRole('button', { name: 'Editar esta entrada' });
    expect(await titles()).toContain('Hollow Knight: Silksong');
    const added = (await services.games.listGames()).find((game) => game.igdbId === 104)!;
    const entries = await services.journal.listEntries();
    expect(entries.find((entry) => entry.gameId === added.id)?.status).toBe('playing');
  });

  it('adds nothing when the entry is discarded', async () => {
    useFastServices();
    await startNew();
    await chooseSilksong();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar los cambios' }));
    await waitFor(() => expect(screen.queryByText(NOTE)).not.toBeInTheDocument());
    expect(await titles()).not.toContain('Hollow Knight: Silksong');
  });

  it('keeps what was written, with no game added, when saving fails', async () => {
    useFastServices();
    vi.spyOn(services.journal, 'createEntryFromCatalog').mockRejectedValue(
      new ServiceError('provider_unavailable', 'down'),
    );
    await startNew();
    await chooseSilksong();
    choosePlayingOnSecondPage();
    save();
    expect(await screen.findByText(/No se pudo guardar/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('playing');
    expect(await titles()).not.toContain('Hollow Knight: Silksong');
  });

  it('keeps the collection and a new game of their own when the catalogue is down', async () => {
    const { fast } = useFastServices();
    fast.failCatalog(true);
    await startNew();
    type('hollow');
    await waitFor(() =>
      expect(screen.getAllByText('El catálogo no está disponible.').length).toBeGreaterThan(0),
    );
    expect(group('En tu colección').getByRole('option')).toHaveTextContent('Hollow Knight');
    expect(screen.queryByRole('group', { name: 'Del catálogo' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /como juego nuevo/ })).toBeVisible();
  });
});
