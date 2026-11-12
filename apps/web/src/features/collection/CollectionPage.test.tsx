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

describe('Collection: one action per card', () => {
  it('gives every card exactly one link: write the entry, or see the one it has', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    const all = await cards();
    expect(all).toHaveLength(19);
    for (const card of all) {
      expect(within(card).getAllByRole('link')).toHaveLength(1);
    }

    const write = all.filter((card) =>
      within(card).queryByRole('link', { name: /Escribir entrada/ }),
    );
    const view = all.filter((card) =>
      within(card).queryByRole('link', { name: /Ver en el diario/ }),
    );
    // Six games have an entry; the other thirteen can be written.
    expect(view).toHaveLength(6);
    expect(write).toHaveLength(13);
    for (const title of ['Hades', 'Celeste', 'Stardew Valley']) {
      expect(view).toContain(cardOf(title));
    }
    expect(write).toContain(cardOf('Elden Ring'));
  });

  it('does not make the card or its picture a link', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    for (const title of ['Hades', 'Elden Ring']) {
      const card = cardOf(title);
      expect(card.closest('a')).toBeNull();
      expect(
        within(card)
          .getByRole('img', { name: /^Portada de/ })
          .closest('a'),
      ).toBeNull();
    }
  });
});

describe('Collection: "Escribir entrada"', () => {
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
});

describe('Collection: "Ver en el diario"', () => {
  it('names the game in its accessible name, and says "Ver en el diario" on screen', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    const link = within(cardOf('Hades')).getByRole('link', {
      name: 'Ver en el diario la entrada de Hades',
    });
    expect(link).toHaveTextContent('Ver en el diario');
    expect(link).toHaveAttribute('href', '/journal');
  });

  it('goes to the journal asking for the entry, and the book opens on it with the focus on its title', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await cards();
    const seen: unknown[] = [];
    router.subscribe((state) => seen.push(state.location.state));

    fireEvent.click(within(cardOf('Hades')).getByRole('link'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
    expect(seen).toContainEqual({ openEntryGameId: 'game-hades' });
    const heading = await screen.findByRole('heading', { level: 2, name: 'Hades' });
    expect(heading).toBeVisible();
    expect(heading).toHaveFocus();
    expect(screen.queryByRole('button', { name: /Abrir el diario/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Nueva entrada · Página 1 de 2')).not.toBeInTheDocument();
  });

  it('opens the entry of another game, not always the first one', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await cards();
    fireEvent.click(within(cardOf('Celeste')).getByRole('link'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Celeste' })).toBeVisible();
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
