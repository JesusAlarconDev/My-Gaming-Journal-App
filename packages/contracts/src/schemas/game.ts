import { z } from 'zod';
import { GAME_SOURCES, RELEASE_PRECISIONS, STORE_KINDS } from '../game';
import {
  CATALOG_QUERY_MAX,
  CATALOG_QUERY_MIN,
  TITLE_MAX,
  cleanCatalogQuery,
  cleanTitle,
} from '../text';

export const igdbIdSchema = z.int().positive();

/** A genre, theme or game mode. Only the catalogue gives a `slug`, which the web translates. */
export const gameTagSchema = z.object({
  slug: z.string().optional(),
  name: z.string(),
});

/** What the lists (collection, journal) need of a game of the player's collection. */
export const gameSchema = z.object({
  id: z.string(),
  title: z.string(),
  source: z.enum(GAME_SOURCES),
  igdbId: igdbIdSchema.optional(),
  coverUrl: z.string().optional(),
  releaseYear: z.int().optional(),
  platforms: z.array(z.string()),
  genres: z.array(gameTagSchema),
});

export const releaseDateSchema = z.object({
  /** `YYYY-MM-DD`; the parts finer than `precision` mean nothing. */
  date: z.iso.date(),
  precision: z.enum(RELEASE_PRECISIONS),
});

export const storeLinkSchema = z.object({ store: z.enum(STORE_KINDS), url: z.string() });

/** Another game mentioned by a game: a DLC, an expansion or a similar one. */
export const catalogRefSchema = z.object({
  igdbId: igdbIdSchema,
  title: z.string(),
  coverUrl: z.string().optional(),
  /** Whether it has its own catalogue page (a game that could be added). */
  hasPage: z.boolean(),
});

/** An average from 0 to 100 and how many scores it comes from. */
export const scoreSchema = z.object({ score: z.int(), count: z.int() });

export const ageRatingSchema = z.object({ organization: z.string(), rating: z.string() });

export const gameVideoSchema = z.object({ name: z.string(), youtubeId: z.string() });

/** Everything else the catalogue knows about a game. Its texts come in English. */
export const gameDetailsSchema = z.object({
  releaseDate: releaseDateSchema.optional(),
  summary: z.string().optional(),
  storyline: z.string().optional(),
  themes: z.array(gameTagSchema),
  gameModes: z.array(gameTagSchema),
  developers: z.array(z.string()),
  publishers: z.array(z.string()),
  franchise: z.string().optional(),
  ratings: z.object({ critics: scoreSchema.optional(), players: scoreSchema.optional() }),
  ageRatings: z.array(ageRatingSchema),
  /** In seconds. */
  timeToBeat: z
    .object({
      hastily: z.int().optional(),
      normally: z.int().optional(),
      completely: z.int().optional(),
    })
    .optional(),
  screenshots: z.array(z.string()),
  videos: z.array(gameVideoSchema),
  stores: z.array(storeLinkSchema),
  dlcs: z.array(catalogRefSchema),
  expansions: z.array(catalogRefSchema),
  similarGames: z.array(catalogRefSchema),
});

export const gameWithDetailsSchema = gameSchema.extend({ details: gameDetailsSchema });

/** One result of a catalogue search. */
export const catalogSearchHitSchema = z.object({
  igdbId: igdbIdSchema,
  title: z.string(),
  coverUrl: z.string().optional(),
  releaseYear: z.int().optional(),
  /** The day it first came out, as `YYYY-MM-DD`. */
  releaseDate: z.string().optional(),
  platforms: z.array(z.string()),
  /** The player's game, when it is already in their collection. */
  collectionGameId: z.string().optional(),
});

/** A catalogue game's whole page. */
export const catalogGameSchema = catalogSearchHitSchema.extend({
  genres: z.array(gameTagSchema),
  details: gameDetailsSchema,
});

const title = z
  .string()
  .transform(cleanTitle)
  .pipe(
    z
      .string()
      .min(1, 'The title is empty')
      .max(TITLE_MAX, `The title is longer than ${TITLE_MAX} characters`),
  );

/** The title of a game the player creates, cleaned of stray whitespace before it is checked. */
export const gameTitleInputSchema = z.object({ title });

export const catalogSearchQuerySchema = z.object({
  q: z
    .string()
    .transform(cleanCatalogQuery)
    .pipe(
      z
        .string()
        .min(CATALOG_QUERY_MIN, `Type at least ${CATALOG_QUERY_MIN} characters`)
        .max(CATALOG_QUERY_MAX, `The search is longer than ${CATALOG_QUERY_MAX} characters`),
    ),
});

export const addCatalogGameSchema = z.object({ igdbId: igdbIdSchema });

/** What creates a game of the collection: a title or a catalogue id, exactly one of the two. */
export const gameCreateInputSchema = z
  .object({ title: title.optional(), igdbId: igdbIdSchema.optional() })
  .superRefine((value, ctx) => {
    if ((value.title === undefined) === (value.igdbId === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['title'],
        message: 'Send either a title or a catalogue id',
      });
    }
  })
  .transform((value): { title: string } | { igdbId: number } =>
    value.igdbId === undefined ? { title: value.title ?? '' } : { igdbId: value.igdbId },
  );
