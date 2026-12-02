import { emptyGameDetails, normalizeTitle } from '@game-journal/contracts';
import {
  ProviderUnavailableError,
  type CatalogGameData,
  type CatalogHitData,
  type GameCatalogProvider,
} from '../services/catalog/provider';

const cover = (name: string) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${name}.jpg`;

const PC = 'PC (Microsoft Windows)';

/** The fake catalogue's games. Two share a title, one has no cover and one has no release date. */
export const FAKE_CATALOG: readonly CatalogGameData[] = [
  {
    igdbId: 101,
    title: 'Hollow Knight',
    coverUrl: cover('hollow'),
    releaseYear: 2017,
    platforms: [PC, 'Nintendo Switch'],
    genres: [{ slug: 'platform', name: 'Platform' }],
    details: {
      ...emptyGameDetails(),
      releaseDate: { date: '2017-02-24', precision: 'day' },
      summary: 'A challenging 2D action-adventure.',
      themes: [{ slug: 'fantasy', name: 'Fantasy' }],
      gameModes: [{ slug: 'single-player', name: 'Single player' }],
      developers: ['Team Cherry'],
      publishers: ['Team Cherry'],
      ratings: { players: { score: 89, count: 1200 } },
      stores: [{ store: 'steam', url: 'https://store.steampowered.com/app/367520' }],
      dlcs: [{ igdbId: 901, title: 'The Grimm Troupe', hasPage: false }],
      similarGames: [{ igdbId: 102, title: 'Doom', coverUrl: cover('doom93'), hasPage: true }],
    },
  },
  {
    igdbId: 102,
    title: 'Doom',
    coverUrl: cover('doom93'),
    releaseYear: 1993,
    platforms: ['DOS'],
    genres: [{ slug: 'shooter', name: 'Shooter' }],
    details: emptyGameDetails(),
  },
  {
    igdbId: 103,
    title: 'Doom',
    coverUrl: cover('doom16'),
    releaseYear: 2016,
    platforms: [PC],
    genres: [{ slug: 'shooter', name: 'Shooter' }],
    details: emptyGameDetails(),
  },
  {
    igdbId: 104,
    title: 'Obscure Gem',
    releaseYear: 2001,
    platforms: [],
    genres: [],
    details: emptyGameDetails(),
  },
  {
    igdbId: 105,
    title: 'Future Quest',
    coverUrl: cover('future'),
    platforms: [PC],
    genres: [{ slug: 'adventure', name: 'Adventure' }],
    details: emptyGameDetails(),
  },
];

/** What a search says of a game: its page without the genres and details. */
function toHit({
  igdbId,
  title,
  coverUrl,
  releaseYear,
  platforms,
}: CatalogGameData): CatalogHitData {
  return {
    igdbId,
    title,
    platforms,
    ...(coverUrl ? { coverUrl } : {}),
    ...(releaseYear ? { releaseYear } : {}),
  };
}

export interface FakeCatalog extends GameCatalogProvider {
  /** While true, every call fails as an unreachable provider does. */
  down: boolean;
  /** What each stored game answers; tests change it to see a refresh. */
  games: CatalogGameData[];
  /** The calls made, such as `search:hollow` or `game:101`. */
  calls: string[];
  /** Back to the starting games, up and with no calls. */
  reset(): void;
}

export function createFakeCatalog(): FakeCatalog {
  const answer = <T>(call: string, value: () => T): Promise<T> => {
    fake.calls.push(call);
    return fake.down
      ? Promise.reject(new ProviderUnavailableError('The fake catalogue is down'))
      : Promise.resolve(structuredClone(value()));
  };
  const fake: FakeCatalog = {
    down: false,
    games: structuredClone([...FAKE_CATALOG]),
    calls: [],
    reset() {
      fake.down = false;
      fake.games = structuredClone([...FAKE_CATALOG]);
      fake.calls = [];
    },
    search: (text) =>
      answer(`search:${text}`, () =>
        fake.games
          .filter((game) => normalizeTitle(game.title).includes(normalizeTitle(text)))
          .map(toHit),
      ),
    getGame: (igdbId) =>
      answer(`game:${igdbId}`, () => fake.games.find((game) => game.igdbId === igdbId)),
  };
  return fake;
}
