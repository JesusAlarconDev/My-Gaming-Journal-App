import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GameDetailPage } from '@/features/collection/GameDetailPage';
import { CollectionPage } from '@/features/collection/CollectionPage';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { JournalPage } from './JournalPage';

const pages = {
  journal: <JournalPage />,
  collection: <CollectionPage />,
  game: <GameDetailPage />,
};

const titleLink = () =>
  within(screen.getByRole('heading', { level: 2, name: 'Hades' })).queryByRole('link', {
    name: 'Hades',
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('The title of an entry in the book', () => {
  it('leads to the page of its game when it is read, with no query', async () => {
    useFastServices();
    renderApp(pages, { pathname: '/journal', state: { openEntryGameId: 'game-hades' } });
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    expect(titleLink()).toHaveAttribute('href', '/collection/game-hades');
  });

  it('keeps the focus on the title, which the book gives it when it opens an entry', async () => {
    useFastServices();
    renderApp(pages, { pathname: '/journal', state: { openEntryGameId: 'game-hades' } });
    const heading = await screen.findByRole('heading', { level: 2, name: 'Hades' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('is not a link while the entry is written or edited', async () => {
    useFastServices();
    renderApp(pages, { pathname: '/journal', state: { openEntryGameId: 'game-hades' } });
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    fireEvent.click(screen.getByRole('button', { name: 'Editar esta entrada' }));
    await screen.findByRole('button', { name: /Guardar/ });
    expect(screen.queryByRole('link', { name: 'Hades' })).toBeNull();
  });

  it('is not a link on the new page either', async () => {
    useFastServices();
    renderApp(pages, { pathname: '/journal', state: { newEntryGameId: 'game-elden-ring' } });
    await screen.findByRole('heading', { level: 2, name: 'Elden Ring' });
    expect(screen.queryByRole('link', { name: 'Elden Ring' })).toBeNull();
  });

  it('opens the page of the game, and "Volver a la Colección" leads to the Collection', async () => {
    useFastServices();
    const { router } = renderApp(pages, {
      pathname: '/journal',
      state: { openEntryGameId: 'game-hades' },
    });
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    fireEvent.click(titleLink()!);

    expect(await screen.findByRole('heading', { level: 1, name: 'Hades' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/collection/game-hades');

    fireEvent.click(screen.getByRole('link', { name: 'Volver a la Colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    expect(router.state.location.search).toBe('');
    expect(await screen.findByRole('searchbox', { name: 'Buscar por título' })).toBeVisible();
  });
});
