import { catalogGameSchema, emptyGameDetails } from '@game-journal/contracts';
import { imageUrl, storeLink, toCatalogGame, toSearchHits } from './mapping';

const day = (iso: string) => Date.parse(iso) / 1000;
const RELEASE = day('2017-02-24T00:00:00Z');

const IMAGES = 'https://images.igdb.com/igdb/image/upload';

/** Trimmed from the shape IGDB answers with expanded fields. */
const ROW = {
  id: 14593,
  name: 'Hollow Knight',
  cover: { id: 1, image_id: 'co93cr' },
  first_release_date: RELEASE,
  release_dates: [
    { date: day('2018-06-12T00:00:00Z'), date_format: { format: 'YYYY' } },
    { date: RELEASE, date_format: { format: 'YYYYMMMMDD' } },
  ],
  platforms: [{ name: 'PC (Microsoft Windows)' }, { name: 'Nintendo Switch' }],
  summary: 'A 2D adventure.',
  storyline: 'Beneath the town of Dirtmouth…',
  genres: [{ name: 'Platform', slug: 'platform' }],
  themes: [{ name: 'Fantasy', slug: 'fantasy' }],
  game_modes: [{ name: 'Single player', slug: 'single-player' }],
  involved_companies: [
    { developer: true, publisher: true, company: { name: 'Team Cherry' } },
    { developer: false, publisher: true, company: { name: 'Another Publisher' } },
  ],
  franchises: [{ name: 'Hollow Knight' }],
  aggregated_rating: 87.4,
  aggregated_rating_count: 20,
  rating: 89.6,
  rating_count: 1500,
  age_ratings: [
    { organization: { name: 'PEGI' }, rating_category: { rating: '7' } },
    { organization: { name: 'USK' }, rating_category: { rating: '6' } },
    { organization: { name: 'ESRB' }, rating_category: { rating: 'E10' } },
  ],
  screenshots: Array.from({ length: 9 }, (_, index) => ({ image_id: `sc${index}` })),
  videos: [
    { name: 'Launch Trailer', video_id: 'UAO2urG23S4' },
    { name: 'Broken', video_id: 'x"><script>' },
  ],
  websites: [
    { url: 'https://en.wikipedia.org/wiki/Hollow_Knight', type: { type: 'Wikipedia' } },
    { url: 'https://www.gog.com/game/hollow_knight', type: { type: 'GOG' } },
    { url: 'https://store.steampowered.com/app/367520', type: { type: 'Steam' } },
    { url: 'https://hollowknight.com', type: { type: 'Official Website' } },
    { url: 'http://insecure.example.com', type: { type: 'Official Website' } },
    { url: 'https://discord.gg/hollow', type: { type: 'Discord' } },
  ],
  dlcs: [{ id: 2, name: 'The Grimm Troupe', game_type: { type: 'DLC / Addon' } }],
  expansions: [{ id: 3, name: 'Godmaster', game_type: { type: 'Expansion' } }],
  similar_games: [
    {
      id: 4,
      name: 'Ori',
      cover: { image_id: 'co1' },
      game_type: { type: 'Main Game' },
      first_release_date: RELEASE,
      platforms: [6],
    },
    {
      id: 5,
      name: 'Ori Definitive',
      game_type: { type: 'Main Game' },
      version_parent: 4,
      first_release_date: RELEASE,
      platforms: [6],
    },
    {
      id: 6,
      name: 'Ori LCD',
      game_type: { type: 'Main Game' },
      first_release_date: RELEASE,
      platforms: [411],
    },
    {
      id: 7,
      name: 'Ori Next',
      game_type: { type: 'Main Game' },
      first_release_date: day('2999-01-01T00:00:00Z'),
      platforms: [6],
    },
  ],
};

describe('toCatalogGame', () => {
  it('turns a whole game into the app shape', () => {
    const game = toCatalogGame(ROW, { hastily: 90000, normally: 144000.4, completely: 0 })!;
    expect(catalogGameSchema.parse(game)).toEqual(game);
    expect(game).toMatchObject({
      igdbId: 14593,
      title: 'Hollow Knight',
      coverUrl: `${IMAGES}/t_cover_big/co93cr.jpg`,
      releaseYear: 2017,
      platforms: ['PC (Microsoft Windows)', 'Nintendo Switch'],
      genres: [{ slug: 'platform', name: 'Platform' }],
    });
    expect(game.details).toMatchObject({
      releaseDate: { date: '2017-02-24', precision: 'day' },
      summary: 'A 2D adventure.',
      developers: ['Team Cherry'],
      publishers: ['Team Cherry', 'Another Publisher'],
      franchise: 'Hollow Knight',
      ratings: { critics: { score: 87, count: 20 }, players: { score: 90, count: 1500 } },
      ageRatings: [
        { organization: 'PEGI', rating: '7' },
        { organization: 'ESRB', rating: 'E10' },
      ],
      timeToBeat: { hastily: 90000, normally: 144000 },
      videos: [{ name: 'Launch Trailer', youtubeId: 'UAO2urG23S4' }],
      stores: [
        { store: 'official', url: 'https://hollowknight.com/' },
        { store: 'steam', url: 'https://store.steampowered.com/app/367520' },
        { store: 'gog', url: 'https://www.gog.com/game/hollow_knight' },
      ],
      dlcs: [{ igdbId: 2, title: 'The Grimm Troupe', hasPage: false }],
      expansions: [{ igdbId: 3, title: 'Godmaster', hasPage: false }],
      similarGames: [
        { igdbId: 4, title: 'Ori', coverUrl: `${IMAGES}/t_cover_small/co1.jpg`, hasPage: true },
        { igdbId: 5, title: 'Ori Definitive', hasPage: false },
        { igdbId: 6, title: 'Ori LCD', hasPage: false },
        { igdbId: 7, title: 'Ori Next', hasPage: false },
      ],
    });
    expect(game.details.screenshots).toHaveLength(6);
    expect(game.details.screenshots[0]).toBe(`${IMAGES}/t_screenshot_big/sc0.jpg`);
  });

  it('accepts a game with only a name', () => {
    expect(toCatalogGame({ id: 1, name: 'Bare' }, undefined)).toEqual({
      igdbId: 1,
      title: 'Bare',
      platforms: [],
      genres: [],
      details: emptyGameDetails(),
    });
  });

  it('leaves out what it cannot read instead of failing', () => {
    const game = toCatalogGame(
      { id: 1, name: 'Odd', summary: 42, genres: [null, { name: 'RPG' }], screenshots: 'none' },
      { normally: 'long' },
    )!;
    expect(game.genres).toEqual([{ name: 'RPG' }]);
    expect(game.details.summary).toBeUndefined();
    expect(game.details.screenshots).toEqual([]);
    expect(game.details.timeToBeat).toBeUndefined();
  });

  it.each([
    ['YYYYMMMMDD', 'day'],
    ['YYYYMMMM', 'month'],
    ['YYYYQ3', 'quarter'],
    ['YYYY', 'year'],
  ])('reads the date format %s as precision %s', (format, precision) => {
    const row = { id: 1, name: 'X', first_release_date: RELEASE };
    const game = toCatalogGame(
      { ...row, release_dates: [{ date: RELEASE, date_format: { format } }] },
      undefined,
    )!;
    expect(game.details.releaseDate).toEqual({ date: '2017-02-24', precision });
  });

  it('has no release date when it is to be decided or unknown', () => {
    const toBeDecided = toCatalogGame(
      {
        id: 1,
        name: 'X',
        first_release_date: RELEASE,
        release_dates: [{ date: RELEASE, date_format: { format: 'TBD' } }],
      },
      undefined,
    )!;
    expect(toBeDecided.details.releaseDate).toBeUndefined();
    expect(toCatalogGame({ id: 1, name: 'X' }, undefined)!.details.releaseDate).toBeUndefined();
  });

  it('returns nothing for a row without an id or a name', () => {
    expect(toCatalogGame({ name: 'No id' }, undefined)).toBeUndefined();
    expect(toCatalogGame({ id: 1 }, undefined)).toBeUndefined();
  });
});

describe('toSearchHits', () => {
  const row = (id: number, platforms: number[], ratings?: number) => ({
    id,
    name: `Game ${id}`,
    platforms: platforms.map((platform) => ({ id: platform, name: `P${platform}` })),
    ...(ratings === undefined ? {} : { total_rating_count: ratings }),
  });
  const ids = (rows: unknown[]) => toSearchHits(rows).map((hit) => hit.igdbId);

  it('leaves out toys, video discs and what has no platform (012 CA 7)', () => {
    expect(
      ids([
        row(1, [411]),
        row(2, [377]),
        row(3, [238, 239]),
        row(4, []),
        row(5, [411, 6]),
        row(6, [130]),
      ]),
    ).toEqual([5, 6]);
  });

  it('keeps the 20 best known, in the order they came', () => {
    const rows = Array.from({ length: 30 }, (_, index) => row(index + 1, [6], index));
    expect(ids(rows)).toEqual(Array.from({ length: 20 }, (_, index) => index + 11));
    expect(ids([row(1, [6]), row(2, [6], 5)])).toEqual([1, 2]);
  });

  it('keeps the readable rows', () => {
    const nine = { id: 9, name: 'Nine', platforms: [{ id: 6, name: 'PC' }] };
    expect(toSearchHits([ROW, { id: 'bad' }, nine])).toEqual([
      {
        igdbId: 14593,
        title: 'Hollow Knight',
        coverUrl: `${IMAGES}/t_cover_big/co93cr.jpg`,
        releaseYear: 2017,
        releaseDate: '2017-02-24',
        platforms: ['PC (Microsoft Windows)', 'Nintendo Switch'],
      },
      { igdbId: 9, title: 'Nine', platforms: ['PC'] },
    ]);
  });
});

describe('imageUrl', () => {
  it('rejects an image id that could change the address', () => {
    for (const id of [undefined, '', '../x', 'a/b', 'a?b=1', 'a.jpg']) {
      expect(imageUrl(id, 'cover_big')).toBeUndefined();
    }
  });
});

describe('storeLink', () => {
  it.each([
    ['https://store.steampowered.com/app/1', 'steam'],
    ['https://store.epicgames.com/p/x', 'epic'],
    ['https://team.itch.io/game', 'itch'],
    ['https://store.playstation.com/x', 'playstation'],
    ['https://www.xbox.com/games/x', 'xbox'],
    ['https://www.microsoft.com/p/x', 'xbox'],
    ['https://www.nintendo.com/store/x', 'nintendo'],
    ['https://apps.apple.com/app/x', 'other'],
  ])('recognises %s as %s', (url, store) => {
    expect(storeLink(url, undefined)?.store).toBe(store);
  });

  it('drops what is not https, a look-alike domain, credentials and other sites', () => {
    expect(storeLink('http://store.steampowered.com/app/1', 'Steam')).toBeUndefined();
    expect(storeLink('javascript:alert(1)', 'Official Website')).toBeUndefined();
    expect(storeLink('https://notgog.com/x', 'GOG')).toBeUndefined();
    expect(storeLink('https://user:pw@gog.com/x', 'GOG')).toBeUndefined();
    expect(storeLink('not a url', 'Official Website')).toBeUndefined();
    expect(storeLink('https://www.reddit.com/r/x', 'Reddit')).toBeUndefined();
  });
});
