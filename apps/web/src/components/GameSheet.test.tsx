import { fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { emptyGameDetails, type GameDetails, type Locale } from '@game-journal/contracts';
import { LocaleProvider } from '@/app/LocaleProvider';
import { ExternalLink } from './ui/ExternalLink';
import { GameSheet } from './GameSheet';
import { ScreenshotGallery } from './ScreenshotGallery';

const FULL: GameDetails = {
  releaseDate: { date: '2017-02-24', precision: 'day' },
  summary: 'A 2D adventure.',
  storyline: 'Beneath the town…',
  themes: [{ slug: 'fantasy', name: 'Fantasy' }],
  gameModes: [{ slug: 'single-player', name: 'Single player' }],
  developers: ['Team Cherry'],
  publishers: ['Team Cherry'],
  franchise: 'Hollow Knight',
  ratings: { critics: { score: 87, count: 20 } },
  ageRatings: [{ organization: 'PEGI', rating: '7' }],
  timeToBeat: { normally: 97_200 },
  screenshots: ['https://images.igdb.com/igdb/image/upload/t_screenshot_big/a.jpg'],
  videos: [{ name: 'Launch Trailer', youtubeId: 'UAO2urG23S4' }],
  stores: [
    { store: 'steam', url: 'https://store.steampowered.com/app/367520' },
    { store: 'other', url: 'https://www.meta.com/experiences/1' },
    { store: 'gog', url: 'http://www.gog.com/insecure' },
  ],
  dlcs: [{ igdbId: 2, title: 'The Grimm Troupe', hasPage: false }],
  expansions: [],
  similarGames: [{ igdbId: 4, title: 'Ori', hasPage: true }],
};

function show(props: Partial<React.ComponentProps<typeof GameSheet>> = {}, locale: Locale = 'es') {
  return render(
    <MemoryRouter>
      <LocaleProvider initialLocale={locale}>
        <GameSheet
          title="Hollow Knight"
          source="igdb"
          releaseYear={2017}
          platforms={['PC', 'Nintendo Switch']}
          genres={[{ slug: 'platform', name: 'Platform' }]}
          details={FULL}
          catalogHref={(id) => `/collection/catalog/${id}`}
          {...props}
        />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

/** The value next to a label. */
const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling!;

describe('GameSheet (012 CA 13, CA 15, CA 16, CA 17)', () => {
  it('shows everything the catalogue knows', () => {
    show();
    expect(fact('Desarrollador')).toHaveTextContent('Team Cherry');
    expect(fact('Editoras')).toHaveTextContent('Team Cherry');
    expect(fact('Fecha de lanzamiento')).toHaveTextContent('24 de febrero de 2017');
    expect(fact('Géneros')).toHaveTextContent('Plataformas');
    expect(fact('Temas')).toHaveTextContent('Fantasía');
    expect(fact('Modos de juego')).toHaveTextContent('Un jugador');
    expect(within(fact('Plataformas') as HTMLElement).getAllByRole('listitem')).toHaveLength(2);
    expect(fact('Serie')).toHaveTextContent('Hollow Knight');
    expect(fact('Notas')).toHaveTextContent('Crítica: 87 de 100 (20 votos)');
    expect(fact('Clasificación por edades')).toHaveTextContent('PEGI 7');
    expect(fact('Tiempo para terminarlo')).toHaveTextContent('Historia y extras: 27 h');
    expect(screen.getByRole('img', { name: 'Captura 1 de Hollow Knight' })).toHaveAttribute(
      'loading',
      'lazy',
    );
    expect(screen.getByRole('link', { name: /Launch Trailer/ })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=UAO2urG23S4',
    );
    expect(screen.getByText('The Grimm Troupe').closest('a')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ori' })).toHaveAttribute(
      'href',
      '/collection/catalog/4',
    );
    expect(screen.queryByRole('heading', { name: 'Expansiones' })).not.toBeInTheDocument();
  });

  it('names the stores as text, in other tabs, and leaves out what is not https', () => {
    show();
    const stores = within(screen.getByRole('region', { name: 'Dónde encontrarlo' }));
    const steam = stores.getByRole('link', { name: 'Steam (se abre en otra pestaña)' });
    expect(steam).toHaveAttribute('target', '_blank');
    expect(steam).toHaveAttribute('rel', 'noopener noreferrer');
    expect(stores.getByRole('link', { name: /^meta\.com/ })).toBeVisible();
    expect(stores.queryByRole('link', { name: /GOG/ })).not.toBeInTheDocument();
    expect(stores.queryByRole('img')).not.toBeInTheDocument();
  });

  it('marks the catalogue texts as English, and says so in Spanish only', () => {
    const { unmount } = show();
    expect(screen.getByText('A 2D adventure.')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Beneath the town…')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Texto del catálogo, en inglés.')).toBeVisible();
    unmount();
    show({}, 'en');
    expect(screen.queryByText('Text from the catalogue, in English.')).not.toBeInTheDocument();
    expect(fact('Genres')).toHaveTextContent('Platform');
  });

  it('lists the basics of a game with nothing, and no other block', () => {
    show({
      source: 'custom',
      releaseYear: undefined,
      platforms: [],
      genres: [],
      details: emptyGameDetails(),
    });
    for (const label of [
      'Desarrollador',
      'Año de lanzamiento',
      'Géneros',
      'Plataformas',
      'Descripción',
    ]) {
      expect(fact(label)).toHaveTextContent('No especificado');
    }
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByText('Editoras')).not.toBeInTheDocument();
  });

  it('says a catalogue game without a date is to be announced', () => {
    show({ releaseYear: undefined, details: emptyGameDetails() });
    expect(fact('Fecha de lanzamiento')).toHaveTextContent('Por anunciar');
  });

  it('does not mark as English what a game of the player’s own says', () => {
    show({ source: 'custom', details: { ...emptyGameDetails(), summary: 'Una granja.' } });
    expect(screen.getByText('Una granja.')).not.toHaveAttribute('lang');
    expect(screen.queryByText('Texto del catálogo, en inglés.')).not.toBeInTheDocument();
  });
});

const SHOTS = ['a', 'b', 'c'].map(
  (id) => `https://images.igdb.com/igdb/image/upload/t_screenshot_big/${id}.jpg`,
);

describe('screenshots (012 CA 33)', () => {
  const open = (n: number) => {
    show({ details: { ...FULL, screenshots: SHOTS } });
    const thumbnail = screen.getByRole('button', {
      name: `Ampliar la captura ${n} de Hollow Knight`,
    });
    thumbnail.focus();
    fireEvent.click(thumbnail);
    return thumbnail;
  };
  const viewer = () => screen.getByRole('dialog', { name: 'Capturas de Hollow Knight' });
  const picture = () => within(viewer()).getByRole('img');
  const press = (name: string) => fireEvent.click(within(viewer()).getByRole('button', { name }));

  it('shows the one pressed in its largest size', () => {
    open(2);
    expect(picture()).toHaveAttribute('alt', 'Captura 2 de Hollow Knight');
    expect(picture()).toHaveAttribute(
      'src',
      'https://images.igdb.com/igdb/image/upload/t_1080p/b.jpg',
    );
    expect(within(viewer()).getByText('2 de 3')).toBeVisible();
  });

  it('goes through them with the buttons and the arrow keys, round at the ends', () => {
    open(3);
    press('Captura siguiente');
    expect(within(viewer()).getByText('1 de 3')).toBeVisible();
    press('Captura anterior');
    expect(within(viewer()).getByText('3 de 3')).toBeVisible();
    fireEvent.keyDown(viewer(), { key: 'ArrowLeft' });
    expect(within(viewer()).getByText('2 de 3')).toBeVisible();
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(within(viewer()).getByText('3 de 3')).toBeVisible();
  });

  it.each([
    ['its button', () => press('Cerrar la captura')],
    ['Escape', () => fireEvent(viewer(), new Event('cancel', { cancelable: true }))],
    ['pressing outside', () => fireEvent.click(viewer())],
  ])('closes with %s and gives the focus back', (_, close) => {
    const thumbnail = open(1);
    expect(within(viewer()).getByRole('button', { name: 'Cerrar la captura' })).toHaveFocus();
    fireEvent.click(picture());
    expect(viewer()).toBeInTheDocument();
    close();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(thumbnail).toHaveFocus();
  });

  it('gives the focus back in Strict Mode, as in development', () => {
    render(
      <StrictMode>
        <MemoryRouter>
          <ScreenshotGallery title="Hollow Knight" urls={SHOTS} />
        </MemoryRouter>
      </StrictMode>,
    );
    const thumbnail = screen.getByRole('button', { name: /captura 2 de/ });
    thumbnail.focus();
    fireEvent.click(thumbnail);
    press('Cerrar la captura');
    expect(thumbnail).toHaveFocus();
  });

  it('has no arrows with a single screenshot', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /Ampliar la captura 1/ }));
    expect(screen.queryByRole('button', { name: 'Captura siguiente' })).not.toBeInTheDocument();
  });
});

describe('trailers and similar games (012 CA 34, CA 35)', () => {
  it('shows the picture of each trailer, asked without saying the page', () => {
    show();
    const link = screen.getByRole('link', { name: /Launch Trailer/ });
    expect(link).toHaveAccessibleName('Launch Trailer (se abre en otra pestaña)');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const image = link.querySelector('img')!;
    expect(image).toHaveAttribute('src', 'https://i.ytimg.com/vi/UAO2urG23S4/mqdefault.jpg');
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(image).toHaveAttribute('alt', '');
  });

  it('shows at most six similar games', () => {
    const similarGames = Array.from({ length: 10 }, (_, index) => ({
      igdbId: index + 1,
      title: `Similar ${index + 1}`,
      hasPage: true,
    }));
    show({ details: { ...FULL, similarGames } });
    const section = within(screen.getByRole('region', { name: 'Juegos similares' }));
    expect(section.getAllByRole('listitem')).toHaveLength(6);
  });
});

describe('ExternalLink', () => {
  it.each(['http://example.com', 'javascript:alert(1)', '/relative', 'nonsense'])(
    'shows nothing for %s',
    (href) => {
      const { container } = render(<ExternalLink href={href}>x</ExternalLink>);
      expect(container).toBeEmptyDOMElement();
    },
  );
});
