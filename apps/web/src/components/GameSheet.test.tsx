import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { emptyGameDetails, type GameDetails, type Locale } from '@game-journal/contracts';
import { LocaleProvider } from '@/app/LocaleProvider';
import { ExternalLink } from './ui/ExternalLink';
import { GameSheet } from './GameSheet';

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

describe('ExternalLink', () => {
  it.each(['http://example.com', 'javascript:alert(1)', '/relative', 'nonsense'])(
    'shows nothing for %s',
    (href) => {
      const { container } = render(<ExternalLink href={href}>x</ExternalLink>);
      expect(container).toBeEmptyDOMElement();
    },
  );
});
