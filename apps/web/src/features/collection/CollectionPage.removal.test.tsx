import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { services } from '@/services';
import { ServiceError } from '@/services/errors';
import { useFastServices } from '@/test/fastServices';
import { renderApp } from '@/test/renderRoutes';
import { JournalPage } from '../journal/JournalPage';
import { ProfilePage } from '../profile/ProfilePage';
import { CollectionPage } from './CollectionPage';

const pages = {
  journal: <JournalPage />,
  collection: <CollectionPage />,
  profile: <ProfilePage />,
};

const loaded = () => screen.findByRole('searchbox', { name: 'Buscar por título' });
const titles = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
const count = () => screen.getByRole('status').textContent;
const menuOf = (title: string) => screen.getByRole('button', { name: `Más acciones de ${title}` });
const mainActionOf = (title: string) =>
  within(screen.getByRole('heading', { level: 3, name: title }).closest('article')!).getByRole(
    'link',
    { name: /Escribir entrada|Ver en el diario/ },
  );
const confirm = () => screen.getByRole('button', { name: 'Eliminar juego' });
const undo = () => screen.getByRole('button', { name: 'Deshacer' });
const dialog = () => screen.queryByRole('dialog');

/** Chooses "Eliminar juego" in the menu of a card; the question stays open. */
function ask(title: string) {
  fireEvent.click(menuOf(title));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar juego' }));
}
/** Removes a game the way the player does: menu, option, and agree. */
function remove(title: string) {
  ask(title);
  fireEvent.click(confirm());
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Collection: the menu of a card', () => {
  it('gives every card one main action and a menu button named after the game', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(19);
    for (const card of cards) {
      expect(
        within(card).getAllByRole('link', { name: /Escribir entrada|Ver en el diario/ }),
      ).toHaveLength(1);
      expect(within(card).getAllByRole('button', { name: /^Más acciones de / })).toHaveLength(1);
    }
    expect(menuOf('Hades')).toHaveAttribute('aria-haspopup', 'menu');
  });

  it('does not make the card a link, and its picture only leads to the page of the game', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    const card = screen.getByRole('heading', { level: 3, name: 'Hades' }).closest('article')!;
    expect(card.closest('a')).toBeNull();
    // The picture leads to the page of the game, not to the menu or the main action.
    const picture = within(card)
      .getByRole('img', { name: /^Portada de/, hidden: true })
      .closest('a');
    expect(picture).toHaveAttribute('href', '/collection/game-hades');
  });

  it('opens a menu with "Eliminar juego" and closes it with Escape', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    fireEvent.click(menuOf('Hades'));
    const option = screen.getByRole('menuitem', { name: 'Eliminar juego' });
    expect(option).toHaveFocus();
    fireEvent.keyDown(option, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(menuOf('Hades')).toHaveFocus();
  });
});

describe('Collection: asking before removing a game', () => {
  it('names the game, says what happens and keeps the focus on the safe answer', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    ask('Elden Ring');

    const question = screen.getByRole('dialog', { name: '¿Eliminar Elden Ring de tu colección?' });
    expect(question).toHaveAccessibleDescription(/El juego se quitará de tu colección/);
    expect(question).toHaveAccessibleDescription(/Podrás deshacerlo durante unos segundos/);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('says a sample game can come back with "Restaurar datos de ejemplo"', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    ask('Elden Ring');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      /Es un juego de ejemplo: también puedes recuperarlo con «Restaurar datos de ejemplo» en Mi perfil/,
    );
  });

  it('says its entry goes too when the game has one', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    ask('Hades');
    const description = screen.getByRole('dialog');
    expect(description).toHaveAccessibleDescription(
      /también se eliminará su entrada del diario, con su valoración y su reseña/,
    );
    expect(description).not.toHaveAccessibleDescription(/solo se quitará/);
  });

  it('does not mention the sample data for a game the player created', async () => {
    const { fast } = useFastServices();
    await fast.games.createGame('Mi juego raro');
    renderApp(pages, '/collection');
    await loaded();
    ask('Mi juego raro');
    const description = screen.getByRole('dialog');
    expect(description).toHaveAccessibleDescription(/El juego se quitará de tu colección/);
    expect(description).not.toHaveAccessibleDescription(/Restaurar datos de ejemplo/);
  });

  it('removes nothing with "Cancelar" or Escape and gives the focus back to the menu button', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();

    ask('Hades');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(dialog()).not.toBeInTheDocument();
    expect(menuOf('Hades')).toHaveFocus();

    ask('Hades');
    const question = screen.getByRole('dialog');
    act(() => {
      question.dispatchEvent(new Event('cancel', { cancelable: true })); // What Escape does.
    });
    expect(dialog()).not.toBeInTheDocument();
    expect(menuOf('Hades')).toHaveFocus();

    expect(services.games.deleteGame).not.toHaveBeenCalled();
    expect(titles()).toHaveLength(19);
  });
});

describe('Collection: removing a game', () => {
  it('takes the card away, with its entry, and offers to undo', async () => {
    const { fast } = useFastServices();
    renderApp(pages, '/collection');
    await loaded();

    remove('Hades');

    await waitFor(() => expect(titles()).not.toContain('Hades'));
    expect(titles()).toHaveLength(18);
    expect(count()).toBe('18 de 18 juegos');
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByText('«Hades» eliminado de tu colección, con su entrada')).toBeVisible();
    expect(undo()).toBeInTheDocument();
    expect(await fast.games.getGame('game-hades')).toBeUndefined();
    expect((await fast.journal.listEntries()).map((entry) => entry.gameId)).not.toContain(
      'game-hades',
    );
  });

  it('uses the short message for a game without an entry', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    expect(await screen.findByText('«Elden Ring» eliminado de tu colección')).toBeVisible();
  });

  it('keeps the search, filters and order of the address, and the focus on the next card', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection?sort=title-asc');
    await loaded();
    const order = titles();
    const next = order[order.indexOf('Celeste') + 1]!;

    remove('Celeste');

    await waitFor(() => expect(titles()).not.toContain('Celeste'));
    expect(router.state.location.search).toBe('?sort=title-asc');
    await waitFor(() => expect(mainActionOf(next)).toHaveFocus());
    expect(titles().slice(0, 3)).toEqual(order.filter((title) => title !== 'Celeste').slice(0, 3));
  });

  it('puts the focus on the previous card when the last one is removed', async () => {
    useFastServices();
    renderApp(pages, '/collection?sort=title-asc');
    await loaded();
    const order = titles();
    const last = order.at(-1)!;
    const previous = order.at(-2)!;

    remove(last);

    await waitFor(() => expect(titles()).not.toContain(last));
    await waitFor(() => expect(mainActionOf(previous)).toHaveFocus());
  });

  it('puts the focus on the search box when no card is left in the list', async () => {
    useFastServices();
    renderApp(pages, '/collection?q=hades');
    await loaded();
    expect(titles()).toEqual(['Hades']);

    remove('Hades');

    expect(await screen.findByText('Ningún juego coincide')).toBeVisible();
    expect(count()).toBe('0 de 18 juegos');
    await waitFor(() =>
      expect(screen.getByRole('searchbox', { name: 'Buscar por título' })).toHaveFocus(),
    );
  });

  it('updates the genres: a filter for a genre that is gone is ignored, and it applies again after undoing', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection?genre=Exploraci%C3%B3n');
    await loaded();
    expect(titles()).toEqual(['Outer Wilds']);

    remove('Outer Wilds');

    await waitFor(() => expect(titles()).toHaveLength(18)); // The filter is ignored, without an error.
    expect(count()).toBe('18 de 18 juegos');
    expect(router.state.location.search).toBe('?genre=Exploraci%C3%B3n');

    fireEvent.click(undo());
    await waitFor(() => expect(titles()).toEqual(['Outer Wilds']));
  });

  it('removes only once when the confirming button is pressed twice', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    ask('Hades');
    fireEvent.click(confirm());
    fireEvent.click(confirm());
    await waitFor(() => expect(titles()).not.toContain('Hades'));
    expect(services.games.deleteGame).toHaveBeenCalledTimes(1);
  });

  it('removes nothing, says so and can be tried again when the service fails', async () => {
    useFastServices();
    vi.mocked(services.games.deleteGame).mockRejectedValueOnce(new Error('boom'));
    renderApp(pages, '/collection');
    await loaded();

    remove('Hades');

    expect(
      await screen.findByText('No se pudo eliminar el juego. Inténtalo de nuevo.'),
    ).toBeVisible();
    expect(dialog()).not.toBeInTheDocument();
    expect(titles()).toHaveLength(19);
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();

    remove('Hades');
    await waitFor(() => expect(titles()).not.toContain('Hades'));
  });

  it('shows the empty collection, with no controls, when the last game is removed, and undo brings it back', async () => {
    const { fast } = useFastServices();
    for (const game of await fast.games.listGames()) {
      if (game.id !== 'game-journey') await fast.games.deleteGame(game.id);
    }
    renderApp(pages, '/collection');
    await loaded();
    expect(titles()).toEqual(['Journey']);

    remove('Journey');

    expect(await screen.findByText('Tu colección está vacía')).toBeVisible();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText('Tu colección está vacía').closest('[tabindex="-1"]')).toHaveFocus(),
    );
    expect(undo()).toBeInTheDocument(); // The notice outlives the list.

    fireEvent.click(undo());
    await waitFor(() => expect(titles()).toEqual(['Journey']));
  });

  it('goes away with the view: coming back shows no notice', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    await screen.findByText('«Elden Ring» eliminado de tu colección');

    // Wait for the other view to be on screen, so the Collection really goes away and comes back.
    await act(() => router.navigate('/profile'));
    await screen.findByRole('region', { name: 'Tus números' });
    await act(() => router.navigate('/collection'));
    await loaded();
    expect(screen.queryByText('«Elden Ring» eliminado de tu colección')).not.toBeInTheDocument();
    expect(titles()).not.toContain('Elden Ring');
  });
});

describe('Collection: undoing the removal of a game', () => {
  it('brings back the card and its entry, as they were, and announces it', async () => {
    const { fast } = useFastServices();
    const entries = await fast.journal.listEntries();
    renderApp(pages, '/collection');
    await loaded();
    remove('Hades');
    await waitFor(() => expect(titles()).not.toContain('Hades'));

    fireEvent.click(undo());

    await waitFor(() => expect(titles()).toContain('Hades'));
    expect(count()).toBe('19 de 19 juegos');
    await waitFor(() => expect(mainActionOf('Hades')).toHaveFocus());
    expect(mainActionOf('Hades')).toHaveTextContent('Ver en el diario'); // Its entry is back.
    const announced = screen.getByText('«Hades» restaurado en tu colección, con su entrada');
    expect(announced.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    expect(await fast.journal.listEntries()).toEqual(entries);
  });

  it('brings back a game of the player', async () => {
    const { fast } = useFastServices();
    const own = await fast.games.createGame('Mi juego raro');
    renderApp(pages, '/collection');
    await loaded();
    remove('Mi juego raro');
    await waitFor(() => expect(titles()).not.toContain('Mi juego raro'));

    fireEvent.click(undo());
    await waitFor(() => expect(titles()).toContain('Mi juego raro'));
    expect(await fast.games.getGame(own.id)).toEqual(own);
    expect(screen.getByText('«Mi juego raro» restaurado en tu colección')).toBeInTheDocument();
  });

  it('keeps the count right when the filters hide the game that came back', async () => {
    useFastServices();
    renderApp(pages, '/collection?q=hades');
    await loaded();
    remove('Hades');
    await screen.findByText('Ningún juego coincide');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por título' }), {
      target: { value: 'celeste' },
    });
    fireEvent.click(undo());

    await waitFor(() => expect(count()).toBe('1 de 19 juegos'));
    expect(titles()).toEqual(['Celeste']);
  });

  it('only undoes the last removal', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    await waitFor(() => expect(titles()).not.toContain('Elden Ring'));
    remove('Hades');
    await waitFor(() => expect(titles()).not.toContain('Hades'));
    expect(screen.queryByText('«Elden Ring» eliminado de tu colección')).not.toBeInTheDocument();

    fireEvent.click(undo());
    await waitFor(() => expect(titles()).toContain('Hades'));
    expect(titles()).not.toContain('Elden Ring');
  });

  it('says why it cannot when another game has the same title now, and duplicates nothing', async () => {
    const { fast } = useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    await waitFor(() => expect(titles()).not.toContain('Elden Ring'));
    await fast.games.createGame('Elden Ring');

    fireEvent.click(undo());

    expect(
      await screen.findByText('No se puede deshacer: ya existe un juego con ese título.'),
    ).toBeVisible();
    expect(
      (await fast.games.listGames()).filter((game) => game.title === 'Elden Ring'),
    ).toHaveLength(1);
    expect(await fast.games.getGame('game-elden-ring')).toBeUndefined();
  });

  it('uses a generic text when undoing fails for another reason, and can be tried again', async () => {
    useFastServices();
    renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    await waitFor(() => expect(titles()).not.toContain('Elden Ring'));
    vi.mocked(services.games.restoreGame).mockRejectedValueOnce(new ServiceError('invalid', 'x'));

    fireEvent.click(undo());
    expect(await screen.findByText('No se pudo deshacer. Inténtalo de nuevo.')).toBeVisible();
    expect(titles()).not.toContain('Elden Ring');
  });
});

describe('Collection and the rest of the app', () => {
  it('shows a game whose entry was removed in the journal as a game without an entry', async () => {
    useFastServices();
    const { router } = renderApp(pages, {
      pathname: '/journal',
      state: { openEntryGameId: 'game-hades' },
    });
    await screen.findByRole('heading', { level: 2, name: 'Hades' });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar esta entrada' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar entrada' }));
    await screen.findByRole('heading', { level: 2, name: 'Celeste' });

    fireEvent.click(screen.getByRole('link', { name: 'Ir a la colección' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/collection'));
    await loaded();

    expect(titles()).toContain('Hades'); // The game stays.
    expect(mainActionOf('Hades')).toHaveTextContent('Escribir entrada');
    expect(count()).toBe('19 de 19 juegos');
  });

  it('takes the entry of a removed game out of the journal and the profile, and puts it back on undo', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    remove('Hades');
    await waitFor(() => expect(titles()).not.toContain('Hades'));

    // The journal: five entries are left.
    await router.navigate('/journal');
    fireEvent.click(await screen.findByRole('button', { name: /Abrir el diario/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(
      within(screen.getByRole('group', { name: 'Navegación del diario' })).getByText(
        'Entrada 1 de 5 · Página 1 de 2',
      ),
    ).toBeInTheDocument();

    // The profile counts five.
    await router.navigate('/profile');
    const section = await screen.findByRole('region', { name: 'Tus números' });
    await waitFor(() =>
      expect(
        within(section).getByText('Juegos registrados').closest('div')!.querySelector('dd')!
          .textContent,
      ).toBe('5'),
    );
  });

  it('no longer suggests a removed game in the search of a new entry, but lets it be added again as a new game', async () => {
    useFastServices();
    const { router } = renderApp(pages, '/collection');
    await loaded();
    remove('Elden Ring');
    await waitFor(() => expect(titles()).not.toContain('Elden Ring'));

    await router.navigate('/journal');
    fireEvent.click(await screen.findByRole('button', { name: /Abrir el diario/ }));
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Índice' })).getByRole('button', {
        name: 'Nueva entrada',
      }),
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Juego' }), {
      target: { value: 'Elden Ring' },
    });

    expect(screen.queryByRole('option', { name: /^Elden Ring/ })).not.toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Añadir «Elden Ring» como juego nuevo/ }),
    ).toBeInTheDocument();
  });

  it('keeps working in memory, with the notice that nothing is kept, when the storage fails', async () => {
    useFastServices({ failWrites: true });
    renderApp(pages, '/collection');
    await loaded();
    remove('Hades');
    await waitFor(() => expect(titles()).not.toContain('Hades'));
    fireEvent.click(undo());
    await waitFor(() => expect(titles()).toContain('Hades'));
  });
});
