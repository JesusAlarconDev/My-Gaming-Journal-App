import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  emptyGameDetails,
  type CatalogGame,
  type CatalogRef,
  type CatalogSearchHit,
  type Game,
  type GameCreateInput,
  type GameDetails,
  type GameTag,
  type GameWithDetails,
  type ReleaseDate,
  type StoreKind,
  type StoreLink,
} from '../game';
import { TITLE_MAX } from '../text';
import {
  addCatalogGameSchema,
  catalogGameSchema,
  catalogSearchQuerySchema,
  gameCreateInputSchema,
  gameDetailsSchema,
  gameSchema,
  gameTitleInputSchema,
  gameWithDetailsSchema,
} from './game';

const GAME: Game = { id: 'g1', title: 'Hades', source: 'custom', platforms: [], genres: [] };

describe('gameTitleInputSchema', () => {
  it('cleans stray whitespace', () => {
    expect(gameTitleInputSchema.parse({ title: '  Hollow   Knight ' })).toEqual({
      title: 'Hollow Knight',
    });
  });

  it('rejects an empty or blank title', () => {
    expect(gameTitleInputSchema.safeParse({ title: '' }).success).toBe(false);
    expect(gameTitleInputSchema.safeParse({ title: '   ' }).success).toBe(false);
  });

  it(`accepts ${TITLE_MAX} characters and rejects one more`, () => {
    expect(gameTitleInputSchema.safeParse({ title: 'a'.repeat(TITLE_MAX) }).success).toBe(true);
    expect(gameTitleInputSchema.safeParse({ title: 'a'.repeat(TITLE_MAX + 1) }).success).toBe(
      false,
    );
  });

  it('rejects a title that is not text', () => {
    expect(gameTitleInputSchema.safeParse({ title: { $gt: '' } }).success).toBe(false);
    expect(gameTitleInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('gameSchema', () => {
  it('accepts a game with only the required fields', () => {
    expect(gameSchema.parse(GAME)).toEqual(GAME);
  });

  it('rejects an unknown source and a genre that is plain text', () => {
    expect(gameSchema.safeParse({ ...GAME, source: 'steam' }).success).toBe(false);
    expect(gameSchema.safeParse({ ...GAME, genres: ['RPG'] }).success).toBe(false);
  });

  it('accepts the details of a catalogue game', () => {
    const details = {
      ...emptyGameDetails(),
      releaseDate: { date: '2017-02-24', precision: 'day' },
      stores: [{ store: 'steam', url: 'https://store.steampowered.com/app/367520' }],
      similarGames: [{ igdbId: 2, title: 'Ori', hasPage: true }],
    };
    expect(gameDetailsSchema.parse(details)).toEqual(details);
    expect(gameWithDetailsSchema.safeParse({ ...GAME, details }).success).toBe(true);
    expect(
      catalogGameSchema.safeParse({ igdbId: 1, title: 'X', platforms: [], genres: [], details })
        .success,
    ).toBe(true);
  });

  it('rejects a release date that is not a day', () => {
    const details = { ...emptyGameDetails(), releaseDate: { date: '2017', precision: 'year' } };
    expect(gameDetailsSchema.safeParse(details).success).toBe(false);
  });

  it('gives empty details their own lists every time', () => {
    const one = emptyGameDetails();
    one.developers.push('Team Cherry');
    expect(emptyGameDetails().developers).toEqual([]);
  });
});

describe('catalogSearchQuerySchema', () => {
  it('cleans the text before checking its length', () => {
    expect(catalogSearchQuerySchema.parse({ q: ' "hollow"  knight; ' })).toEqual({
      q: 'hollow knight',
    });
    expect(catalogSearchQuerySchema.safeParse({ q: '"a"' }).success).toBe(false);
  });

  it('accepts 2 to 100 characters', () => {
    expect(catalogSearchQuerySchema.safeParse({ q: 'ab' }).success).toBe(true);
    expect(catalogSearchQuerySchema.safeParse({ q: 'a'.repeat(100) }).success).toBe(true);
    expect(catalogSearchQuerySchema.safeParse({ q: 'a' }).success).toBe(false);
    expect(catalogSearchQuerySchema.safeParse({ q: 'a'.repeat(101) }).success).toBe(false);
  });

  it('rejects a missing or repeated parameter', () => {
    expect(catalogSearchQuerySchema.safeParse({}).success).toBe(false);
    expect(catalogSearchQuerySchema.safeParse({ q: ['ab', 'cd'] }).success).toBe(false);
  });
});

describe('addCatalogGameSchema', () => {
  it('accepts only a positive integer id', () => {
    expect(addCatalogGameSchema.safeParse({ igdbId: 14593 }).success).toBe(true);
    for (const igdbId of [0, -1, 1.5, '14593', undefined]) {
      expect(addCatalogGameSchema.safeParse({ igdbId }).success).toBe(false);
    }
  });
});

describe('gameCreateInputSchema', () => {
  it('accepts a title or a catalogue id', () => {
    expect(gameCreateInputSchema.parse({ title: '  Mi   juego ' })).toEqual({ title: 'Mi juego' });
    expect(gameCreateInputSchema.parse({ igdbId: 7 })).toEqual({ igdbId: 7 });
  });

  it('rejects both, none and invalid values, naming the field', () => {
    for (const body of [{}, { title: 'X', igdbId: 7 }]) {
      const result = gameCreateInputSchema.safeParse(body);
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('title');
    }
    expect(gameCreateInputSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(gameCreateInputSchema.safeParse({ igdbId: -2 }).success).toBe(false);
  });
});

describe('inferred types keep their shape', () => {
  it('GameTag', () => {
    expectTypeOf<GameTag>().toEqualTypeOf<{ slug?: string; name: string }>();
  });

  it('Game', () => {
    expectTypeOf<Game>().toEqualTypeOf<{
      id: string;
      title: string;
      source: 'igdb' | 'custom';
      igdbId?: number;
      coverUrl?: string;
      releaseYear?: number;
      platforms: string[];
      genres: GameTag[];
    }>();
  });

  it('GameDetails and GameWithDetails', () => {
    expectTypeOf<ReleaseDate>().toEqualTypeOf<{
      date: string;
      precision: 'day' | 'month' | 'quarter' | 'year';
    }>();
    expectTypeOf<StoreLink>().toEqualTypeOf<{ store: StoreKind; url: string }>();
    expectTypeOf<CatalogRef>().toEqualTypeOf<{
      igdbId: number;
      title: string;
      coverUrl?: string;
      hasPage: boolean;
    }>();
    expectTypeOf<GameDetails>().toEqualTypeOf<{
      releaseDate?: ReleaseDate;
      summary?: string;
      storyline?: string;
      themes: GameTag[];
      gameModes: GameTag[];
      developers: string[];
      publishers: string[];
      franchise?: string;
      ratings: {
        critics?: { score: number; count: number };
        players?: { score: number; count: number };
      };
      ageRatings: { organization: string; rating: string }[];
      timeToBeat?: { hastily?: number; normally?: number; completely?: number };
      screenshots: string[];
      videos: { name: string; youtubeId: string }[];
      stores: StoreLink[];
      dlcs: CatalogRef[];
      expansions: CatalogRef[];
      similarGames: CatalogRef[];
    }>();
    expectTypeOf<GameWithDetails>().branded.toEqualTypeOf<Game & { details: GameDetails }>();
  });

  it('catalogue shapes', () => {
    expectTypeOf<CatalogSearchHit>().toEqualTypeOf<{
      igdbId: number;
      title: string;
      coverUrl?: string;
      releaseYear?: number;
      releaseDate?: string;
      platforms: string[];
      collectionGameId?: string;
    }>();
    expectTypeOf<CatalogGame>().branded.toEqualTypeOf<
      CatalogSearchHit & { genres: GameTag[]; details: GameDetails }
    >();
    expectTypeOf<GameCreateInput>().toEqualTypeOf<{ title: string } | { igdbId: number }>();
  });
});
