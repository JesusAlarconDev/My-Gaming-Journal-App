import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { JournalPage } from '../journal/JournalPage';
import { CollectionPage } from './CollectionPage';

const pages = { journal: <JournalPage />, collection: <CollectionPage /> };

const cards = async () => {
  await screen.findByRole('heading', { level: 3, name: 'Hades' });
  return screen.getAllByRole('article');
};
const cardOf = (title: string) =>
  screen.getByRole('heading', { level: 3, name: title }).closest('article')!;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Collection: "Escribir entrada"', () => {
  it('is offered only on the games that have no entry yet', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    const all = await cards();
    expect(all).toHaveLength(19);

    const withLink = all.filter((card) =>
      within(card).queryByRole('link', { name: /Escribir entrada/ }),
    );
    // Six games have an entry, so the other thirteen can be written.
    expect(withLink).toHaveLength(13);
    for (const title of ['Hades', 'Celeste', 'Stardew Valley']) {
      expect(within(cardOf(title)).queryByRole('link')).not.toBeInTheDocument();
    }
    expect(within(cardOf('Elden Ring')).getByRole('link')).toBeInTheDocument();
  });

  it('names the game in its accessible name, and says "Escribir entrada" on screen', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    const link = within(cardOf('Elden Ring')).getByRole('link', {
      name: 'Escribir entrada de Elden Ring',
    });
    expect(link).toHaveTextContent('Escribir entrada');
    expect(link).toHaveAttribute('href', '/journal');
  });

  it('is a link, so it works with the keyboard like any other', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    const link = within(cardOf('Elden Ring')).getByRole('link');
    link.focus();
    expect(link).toHaveFocus();
  });

  it('goes to the journal with the game in the navigation state, and the book opens on its page', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await cards();
    const seen: unknown[] = [];
    router.subscribe((state) => seen.push(state.location.state));

    fireEvent.click(within(cardOf('Journey')).getByRole('link'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
    expect(seen).toContainEqual({ newEntryGameId: 'game-journey' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Journey' })).toBeVisible();
    expect(screen.getByText('Nueva entrada · Página 1 de 2')).toBeInTheDocument();
  });

  it('leaves the rest of the card as it was', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    const hades = cardOf('Hades');
    expect(within(hades).getByRole('img', { name: 'Portada de Hades' })).toBeInTheDocument();
    expect(within(hades).getByText('Completado')).toBeInTheDocument();
  });
});
