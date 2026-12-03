import { emptyGameDetails, type CatalogGame } from '@game-journal/contracts';
import { MOCK_GAME_DETAILS } from './games';

/** The mock catalogue, only for tests. Two games share a title and one has no cover. */
export const MOCK_CATALOG: Omit<CatalogGame, 'collectionGameId'>[] = [
  {
    // In the sample collection already.
    igdbId: 101,
    title: 'Hollow Knight',
    coverUrl: '/mock/covers/hollow.svg',
    releaseYear: 2017,
    releaseDate: '2017-02-24',
    platforms: ['PC', 'Switch'],
    genres: [{ slug: 'metroidvania', name: 'Metroidvania' }],
    details: MOCK_GAME_DETAILS['game-hollow']!,
  },
  {
    igdbId: 102,
    title: 'Doom',
    releaseYear: 1993,
    releaseDate: '1993-12-10',
    platforms: ['DOS'],
    genres: [{ slug: 'shooter', name: 'Shooter' }],
    details: emptyGameDetails(),
  },
  {
    igdbId: 103,
    title: 'Doom',
    releaseYear: 2016,
    releaseDate: '2016-05-13',
    platforms: ['PC'],
    genres: [{ slug: 'shooter', name: 'Shooter' }],
    details: emptyGameDetails(),
  },
  {
    igdbId: 104,
    title: 'Hollow Knight: Silksong',
    releaseYear: 2025,
    releaseDate: '2025-09-04',
    platforms: ['PC'],
    genres: [{ slug: 'platform', name: 'Platform' }],
    details: {
      ...emptyGameDetails(),
      releaseDate: { date: '2025-09-04', precision: 'day' },
      summary: 'Explore a haunted kingdom.',
      developers: ['Team Cherry'],
      similarGames: [{ igdbId: 101, title: 'Hollow Knight', hasPage: true }],
    },
  },
  {
    igdbId: 105,
    title: 'Future Quest',
    platforms: [],
    genres: [],
    details: emptyGameDetails(),
  },
];
