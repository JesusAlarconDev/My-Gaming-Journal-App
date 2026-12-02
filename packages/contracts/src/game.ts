import type { z } from 'zod';
import type {
  addCatalogGameSchema,
  ageRatingSchema,
  catalogGameSchema,
  catalogRefSchema,
  catalogSearchHitSchema,
  catalogSearchQuerySchema,
  gameCreateInputSchema,
  gameDetailsSchema,
  gameSchema,
  gameTagSchema,
  gameTitleInputSchema,
  gameVideoSchema,
  gameWithDetailsSchema,
  releaseDateSchema,
  scoreSchema,
  storeLinkSchema,
} from './schemas/game';

/** `igdb`: added from the catalogue. `custom`: created by typing its title. */
export const GAME_SOURCES = ['igdb', 'custom'] as const;

export type GameSource = (typeof GAME_SOURCES)[number];

/** How much of a release date is known. */
export const RELEASE_PRECISIONS = ['day', 'month', 'quarter', 'year'] as const;

export type ReleasePrecision = (typeof RELEASE_PRECISIONS)[number];

/** Where a game's page can be; `other` is shown by its domain. */
export const STORE_KINDS = [
  'official',
  'steam',
  'gog',
  'epic',
  'itch',
  'playstation',
  'xbox',
  'nintendo',
  'other',
] as const;

export type StoreKind = (typeof STORE_KINDS)[number];

export type GameTag = z.infer<typeof gameTagSchema>;
export type Game = z.infer<typeof gameSchema>;
export type ReleaseDate = z.infer<typeof releaseDateSchema>;
export type StoreLink = z.infer<typeof storeLinkSchema>;
export type CatalogRef = z.infer<typeof catalogRefSchema>;
export type GameScore = z.infer<typeof scoreSchema>;
export type AgeRating = z.infer<typeof ageRatingSchema>;
export type GameVideo = z.infer<typeof gameVideoSchema>;
export type GameDetails = z.infer<typeof gameDetailsSchema>;
export type GameWithDetails = z.infer<typeof gameWithDetailsSchema>;
export type CatalogSearchHit = z.infer<typeof catalogSearchHitSchema>;
export type CatalogGame = z.infer<typeof catalogGameSchema>;

/** What the player sends to create a game. */
export type GameTitleInput = z.input<typeof gameTitleInputSchema>;
export type CatalogSearchQuery = z.input<typeof catalogSearchQuerySchema>;
export type AddCatalogGameInput = z.input<typeof addCatalogGameSchema>;
/** Either a title (a game of the player's own) or a catalogue id, never both. */
export type GameCreateInput = z.output<typeof gameCreateInputSchema>;

/** The details of a game that has none, such as one the player typed. A new object every time. */
export function emptyGameDetails(): GameDetails {
  return {
    themes: [],
    gameModes: [],
    developers: [],
    publishers: [],
    ratings: {},
    ageRatings: [],
    screenshots: [],
    videos: [],
    stores: [],
    dlcs: [],
    expansions: [],
    similarGames: [],
  };
}
