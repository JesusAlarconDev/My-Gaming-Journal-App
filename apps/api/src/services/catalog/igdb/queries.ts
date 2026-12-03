import { cleanCatalogQuery } from '@game-journal/contracts';

/*
 * Apicalypse queries (https://api-docs.igdb.com). Only fields that are not deprecated. Types are
 * matched by name because the documentation does not publish their ids.
 */

/** The kinds of game a player can add: no DLC, expansions, bundles, editions, mods or ports. */
export const ADDABLE_GAME_TYPES = ['Main Game', 'Remake', 'Remaster', 'Expanded Game'] as const;

/** How many results a search answers with: the best known of the matches. */
export const SEARCH_LIMIT = 20;
/** How many matches are read to choose them: the most IGDB gives in one answer. */
export const SEARCH_POOL = 500;

const addable = [
  `game_type.type = (${ADDABLE_GAME_TYPES.map((type) => `"${type}"`).join(',')})`,
  // A version is an edition of another game.
  'version_parent = null',
].join(' & ');

/** Only what is already out; a game with no date does not pass either. */
const released = (now: Date) => `first_release_date <= ${Math.floor(now.getTime() / 1000)}`;

// An expanded `platforms` comes with the id of each one.
const SEARCH_FIELDS = ['name', 'cover.image_id', 'first_release_date', 'platforms.name'];

/** The fields of a game mentioned by another one. */
const reference = (name: string) =>
  [
    'name',
    'cover.image_id',
    'game_type.type',
    'version_parent',
    'first_release_date',
    'platforms',
  ].map((field) => `${name}.${field}`);

const GAME_FIELDS = [
  ...SEARCH_FIELDS,
  'summary',
  'storyline',
  'release_dates.date',
  'release_dates.date_format.format',
  'genres.name',
  'genres.slug',
  'themes.name',
  'themes.slug',
  'game_modes.name',
  'game_modes.slug',
  'involved_companies.developer',
  'involved_companies.publisher',
  'involved_companies.company.name',
  'franchise.name',
  'franchises.name',
  'collections.name',
  'aggregated_rating',
  'aggregated_rating_count',
  'rating',
  'rating_count',
  'age_ratings.organization.name',
  'age_ratings.rating_category.rating',
  'screenshots.image_id',
  'videos.name',
  'videos.video_id',
  'websites.url',
  'websites.type.type',
  ...reference('dlcs'),
  ...reference('expansions'),
  ...reference('similar_games'),
];

export function searchQuery(text: string, now: Date = new Date()): string {
  // Cleaned again here: nothing may close the quoted text and add clauses of its own.
  const fields = [...SEARCH_FIELDS, 'total_rating_count'].join(',');
  return `search "${cleanCatalogQuery(text)}"; fields ${fields}; where ${addable} & ${released(now)}; limit ${SEARCH_POOL};`;
}

export function gameQuery(igdbId: number, now: Date = new Date()): string {
  return `fields ${GAME_FIELDS.join(',')}; where id = ${Math.trunc(igdbId)} & ${addable} & ${released(now)}; limit 1;`;
}

export function timeToBeatQuery(igdbId: number): string {
  return `fields hastily,normally,completely; where game_id = ${Math.trunc(igdbId)}; limit 1;`;
}
