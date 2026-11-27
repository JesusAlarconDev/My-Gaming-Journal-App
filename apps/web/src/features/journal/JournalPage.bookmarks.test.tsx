import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { CollectionPage } from '../collection/CollectionPage';
import { JournalPage } from './JournalPage';

const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const openCover = async () =>
  fireEvent.click(await screen.findByRole('button', { name: /Abrir el diario/ }));
const rail = () => screen.getByRole('navigation', { name: 'Marcapáginas' });
const tab = (title: string) => within(rail()).queryByRole('button', { name: `Ir a ${title}` });
const toggle = (title: string) => screen.getByRole('button', { name: `Marcapáginas de ${title}` });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('JournalPage: bookmarks', () => {
  it('keeps a bookmark, with its style and colour, for the next visit', async () => {
    const { fast } = useFastServices();
    const first = renderApp(pages, '/journal');
    await openCover();
    fireEvent.click(toggle('Celeste'));
    fireEvent.click(screen.getByRole('radio', { name: 'Pestaña de papel' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Mostaza' }));
    await waitFor(async () =>
      expect(await fast.bookmarks.listBookmarks()).toMatchObject([{ style: 'tab', color: 'gold' }]),
    );
    first.unmount();

    renderApp(pages, '/journal');
    await screen.findByRole('button', { name: /Abrir el diario/ });
    // On the closed cover already.
    await waitFor(() => expect(tab('Celeste')).toHaveClass('bookmark--tab', 'bookmark--gold'));
  });

  it('takes the bookmark away with its entry, and undoing brings the entry back without it', async () => {
    const { fast } = useFastServices();
    const hades = (await fast.journal.listEntries()).find(
      (entry) => entry.gameId === 'game-hades',
    )!;
    await fast.bookmarks.addBookmark(hades.id, { style: 'ribbon', color: 'rose' });
    renderApp(pages, '/journal');
    await openCover();
    fireEvent.click(tab('Hades')!);
    await screen.findByRole('heading', { level: 2, name: 'Hades' });

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar esta entrada' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar entrada' }));
    await waitFor(() => expect(tab('Hades')).not.toBeInTheDocument());

    fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    expect(tab('Hades')).not.toBeInTheDocument();
    expect(document.querySelector('[data-bookmark-tail]')).not.toBeInTheDocument();
    expect(await fast.bookmarks.listBookmarks()).toEqual([]);
  });

  it('has none after going back to the sample data', async () => {
    const { fast } = useFastServices();
    const [entry] = await fast.journal.listEntries();
    await fast.bookmarks.addBookmark(entry!.id, { style: 'ribbon', color: 'sage' });
    await fast.sandbox.resetSampleData();
    renderApp(pages, '/journal');
    await openCover();
    expect(within(rail()).getAllByRole('button')).toHaveLength(1); // Only "Índice".
  });

  it('keeps the journal working, without bookmarks, when they cannot be loaded', async () => {
    useFastServices();
    vi.spyOn(services.bookmarks, 'listBookmarks').mockRejectedValue(new Error('down'));
    renderApp(pages, '/journal');
    await openCover();
    expect(screen.getByRole('heading', { level: 2, name: 'Índice' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcapáginas de/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // No ErrorState.
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Disco Elysium' })).toBeInTheDocument();
  });
});
