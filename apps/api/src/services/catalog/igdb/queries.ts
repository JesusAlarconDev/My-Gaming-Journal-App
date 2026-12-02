import { cleanCatalogQuery } from '@game-journal/contracts';

/*
 * Apicalypse queries (https://api-docs.igdb.com). Only fields that are not deprecated. Types are
 * matched by name because the documentation does not publish their ids.
 */

/** The kinds of game a player can add: no DLC, expansions, bundles, editions, mods or ports. */
export const ADDABLE_GAME_TYPES = ['Main Game', 'Remake', 'Remaster', 'Expanded Game'] as const;

export const SEARCH_LIMIT = 20;

const addable = [
  `game_type.type = (${ADDABLE_GAME_TYPES.map((type) => `"${type}"`).join(',')})`,
  // A version is an edition of another game.
  'version_parent = null',
].join(' & ');

const SEARCH_FIELDS = ['name', 'cover.image_id', 'first_release_date', 'platforms.name'];

/** The fields of a game mentioned by another one. */
const reference = (name: string) =>
  ['name', 'cover.image_id', 'game_type.type', 'version_parent'].map((field) => `${name}.${field}`);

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

export function searchQuery(text: string): string {
  // Cleaned again here: nothing may close the quoted text and add clauses of its own.
  return `search "${cleanCatalogQuery(text)}"; fields ${SEARCH_FIELDS.join(',')}; where ${addable}; limit ${SEARCH_LIMIT};`;
}

export function gameQuery(igdbId: number): string {
  return `fields ${GAME_FIELDS.join(',')}; where id = ${Math.trunc(igdbId)} & ${addable}; limit 1;`;
}

export function timeToBeatQuery(igdbId: number): string {
  return `fields hastily,normally,completely; where game_id = ${Math.trunc(igdbId)}; limit 1;`;
}
