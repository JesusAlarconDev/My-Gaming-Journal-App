import {
  STORE_KINDS,
  type CatalogRef,
  type GameDetails,
  type GameTag,
  type ReleaseDate,
  type ReleasePrecision,
  type StoreKind,
  type StoreLink,
} from '@game-journal/contracts';
import { z } from 'zod';
import { withoutUndefined } from '../../../models/fields';
import type { CatalogGameData, CatalogHitData } from '../provider';
import { ADDABLE_GAME_TYPES, SEARCH_LIMIT } from './queries';

/*
 * IGDB's JSON turned into the app's shapes. Everything from outside is read leniently: a missing or
 * odd value is left out instead of failing the whole game.
 */

const text = z.string().trim().min(1).optional().catch(undefined);
const number = z.number().finite().optional().catch(undefined);
const flag = z.boolean().optional().catch(undefined);

function item<T extends z.ZodType>(schema: T) {
  return schema.optional().catch(undefined);
}

/** The items of a list that can be read. */
function list<T extends z.ZodType>(schema: T) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((values) =>
      values.flatMap((value): z.output<T>[] => {
        const result = schema.safeParse(value);
        return result.success ? [result.data] : [];
      }),
    );
}

const named = z.object({ name: text });
const tag = z.object({ name: text, slug: text });
const image = z.object({ image_id: text });
const kind = z.object({ type: text });

const reference = z.object({
  id: z.int().positive(),
  name: text,
  cover: item(image),
  game_type: item(kind),
  version_parent: z.unknown().optional(),
  first_release_date: number,
  platforms: list(z.int()),
});

const searchRow = z.object({
  id: z.int().positive(),
  name: z.string().trim().min(1),
  cover: item(image),
  first_release_date: number,
  platforms: list(z.object({ id: number, name: text })),
  total_rating_count: number,
});

const gameRow = searchRow.extend({
  summary: text,
  storyline: text,
  release_dates: list(z.object({ date: number, date_format: item(z.object({ format: text })) })),
  genres: list(tag),
  themes: list(tag),
  game_modes: list(tag),
  involved_companies: list(z.object({ developer: flag, publisher: flag, company: item(named) })),
  franchise: item(named),
  franchises: list(named),
  collections: list(named),
  aggregated_rating: number,
  aggregated_rating_count: number,
  rating: number,
  rating_count: number,
  age_ratings: list(
    z.object({
      organization: item(named),
      rating_category: item(z.object({ rating: text })),
    }),
  ),
  screenshots: list(image),
  videos: list(z.object({ name: text, video_id: text })),
  websites: list(z.object({ url: text, type: item(kind) })),
  dlcs: list(reference),
  expansions: list(reference),
  similar_games: list(reference),
});

type GameRow = z.output<typeof gameRow>;

const timeRow = z.object({ hastily: number, normally: number, completely: number });

const MAX_SCREENSHOTS = 6;

/*
 * IGDB lists toys and video discs as games. Its ids for those platforms: DVD player (238), Blu-ray
 * player (239), plug & play (377), handheld LCD (411), Leapster (412, 413), LeapTV (414), V.Smile
 * (439), R-Zone (475), Terebikko (479) and Digiblast (486).
 */
const NOT_VIDEO_GAME_PLATFORMS = new Set([238, 239, 377, 411, 412, 413, 414, 439, 475, 479, 486]);

/** Came out on at least one platform that plays video games. */
function playsOnAny(platformIds: readonly (number | undefined)[]): boolean {
  return platformIds.some((id) => id === undefined || !NOT_VIDEO_GAME_PLATFORMS.has(id));
}

type ImageSize = 'cover_small' | 'cover_big' | 'screenshot_big';

/** Built from the id alone, so it can only point to IGDB's image server over https. */
export function imageUrl(imageId: string | undefined, size: ImageSize): string | undefined {
  if (!imageId || !/^[a-z0-9_]+$/i.test(imageId)) return undefined;
  return `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
}

function unique<T>(values: readonly T[], key: (value: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const value of values) if (!seen.has(key(value))) seen.set(key(value), value);
  return [...seen.values()];
}

function names(values: readonly { name?: string | undefined }[]): string[] {
  return unique(
    values.flatMap(({ name }) => (name ? [name] : [])),
    (name) => name,
  );
}

function tags(values: readonly z.output<typeof tag>[]): GameTag[] {
  return values.flatMap(({ name, slug }) => (name ? [withoutUndefined({ slug, name })] : []));
}

function isoDay(seconds: number | undefined): string | undefined {
  if (seconds === undefined) return undefined;
  const date = new Date(seconds * 1000);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

/** From IGDB's date format name (`YYYYMMMMDD`, `YYYYQ2`, `TBD`…). */
function precisionOf(format: string): ReleasePrecision | undefined {
  const name = format.toUpperCase();
  if (name.includes('TBD')) return undefined;
  if (name.includes('DD')) return 'day';
  if (/Q[1-4]/.test(name)) return 'quarter';
  if (name.includes('MM')) return 'month';
  return name.includes('YYYY') ? 'year' : 'day';
}

function releaseDate(row: GameRow): ReleaseDate | undefined {
  const date = isoDay(row.first_release_date);
  if (!date) return undefined;
  const format = row.release_dates.find((release) => release.date === row.first_release_date)
    ?.date_format?.format;
  const precision = format ? precisionOf(format) : 'day';
  return precision ? { date, precision } : undefined;
}

const STORE_DOMAINS: readonly [Exclude<StoreKind, 'official'>, string][] = [
  ['steam', 'store.steampowered.com'],
  ['gog', 'gog.com'],
  ['epic', 'epicgames.com'],
  ['itch', 'itch.io'],
  ['playstation', 'playstation.com'],
  ['xbox', 'xbox.com'],
  ['xbox', 'microsoft.com'],
  ['nintendo', 'nintendo.com'],
  // Stores without a name of their own here: they are shown by their domain.
  ['other', 'apps.apple.com'],
  ['other', 'itunes.apple.com'],
  ['other', 'play.google.com'],
  ['other', 'meta.com'],
  ['other', 'oculus.com'],
];

/** The official site and the stores; wikis, social networks and anything not `https:` are dropped. */
export function storeLink(url: string, type: string | undefined): StoreLink | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return undefined;
  const host = parsed.hostname;
  const store = STORE_DOMAINS.find(
    ([, domain]) => host === domain || host.endsWith(`.${domain}`),
  )?.[0];
  if (store) return { store, url: parsed.href };
  return type && /official/i.test(type) ? { store: 'official', url: parsed.href } : undefined;
}

function stores(websites: GameRow['websites']): StoreLink[] {
  const links = websites.flatMap(({ url, type }) => {
    const link = url ? storeLink(url, type?.type) : undefined;
    return link ? [link] : [];
  });
  return unique(links, (link) => link.url).sort(
    (a, b) => STORE_KINDS.indexOf(a.store) - STORE_KINDS.indexOf(b.store),
  );
}

function isAddable(game: z.output<typeof reference>): boolean {
  const type = game.game_type?.type;
  const released = game.first_release_date;
  return (
    released !== undefined &&
    released * 1000 <= Date.now() &&
    playsOnAny(game.platforms) &&
    game.version_parent === undefined &&
    (ADDABLE_GAME_TYPES as readonly string[]).includes(type ?? '')
  );
}

function references(games: GameRow['similar_games']): CatalogRef[] {
  return games.flatMap((game) =>
    game.name
      ? [
          withoutUndefined({
            igdbId: game.id,
            title: game.name,
            coverUrl: imageUrl(game.cover?.image_id, 'cover_small'),
            hasPage: isAddable(game),
          }),
        ]
      : [],
  );
}

function score(value: number | undefined, count: number | undefined) {
  if (value === undefined || count === undefined || count < 1) return undefined;
  return { score: Math.round(value), count: Math.round(count) };
}

function ageRatings(values: GameRow['age_ratings']) {
  const known = values.flatMap(({ organization, rating_category }) => {
    const name = organization?.name?.toUpperCase();
    const rating = rating_category?.rating;
    return name && rating && (name === 'PEGI' || name === 'ESRB')
      ? [{ organization: name, rating }]
      : [];
  });
  return unique(known, (rating) => rating.organization).sort((a, b) =>
    b.organization.localeCompare(a.organization),
  );
}

function timeToBeat(row: unknown): GameDetails['timeToBeat'] {
  const parsed = timeRow.safeParse(row);
  if (!parsed.success) return undefined;
  const seconds = (value: number | undefined) =>
    value !== undefined && value > 0 ? Math.round(value) : undefined;
  const times = withoutUndefined({
    hastily: seconds(parsed.data.hastily),
    normally: seconds(parsed.data.normally),
    completely: seconds(parsed.data.completely),
  });
  return Object.keys(times).length > 0 ? times : undefined;
}

function summaryOf(row: z.output<typeof searchRow>): CatalogHitData {
  const date = isoDay(row.first_release_date);
  return withoutUndefined({
    igdbId: row.id,
    title: row.name,
    coverUrl: imageUrl(row.cover?.image_id, 'cover_big'),
    releaseYear: date ? Number(date.slice(0, 4)) : undefined,
    releaseDate: date,
    platforms: names(row.platforms),
  });
}

/** Whether IGDB's row is a video game, and not a toy or a video disc. */
export function isVideoGame(row: unknown): boolean {
  const parsed = searchRow.safeParse(row);
  return parsed.success && playsOnAny(parsed.data.platforms.map(({ id }) => id));
}

/** The best known video games among the matches, in the order they came (by likeness). */
export function toSearchHits(rows: readonly unknown[]): CatalogHitData[] {
  const games = rows.filter(isVideoGame).map((row) => searchRow.parse(row));
  const ratings = (game: (typeof games)[number]) => game.total_rating_count ?? 0;
  const known = new Set([...games].sort((a, b) => ratings(b) - ratings(a)).slice(0, SEARCH_LIMIT));
  return games.filter((game) => known.has(game)).map(summaryOf);
}

/** A game's page, from its row and the row of its time to beat. */
export function toCatalogGame(row: unknown, time: unknown): CatalogGameData | undefined {
  const parsed = gameRow.safeParse(row);
  if (!parsed.success) return undefined;
  const game = parsed.data;
  const companies = (role: 'developer' | 'publisher') =>
    names(
      game.involved_companies.flatMap((involved) =>
        involved[role] && involved.company ? [involved.company] : [],
      ),
    );
  const details: GameDetails = withoutUndefined({
    releaseDate: releaseDate(game),
    summary: game.summary,
    storyline: game.storyline,
    themes: tags(game.themes),
    gameModes: tags(game.game_modes),
    developers: companies('developer'),
    publishers: companies('publisher'),
    franchise: game.franchise?.name ?? names([...game.franchises, ...game.collections])[0],
    ratings: withoutUndefined({
      critics: score(game.aggregated_rating, game.aggregated_rating_count),
      players: score(game.rating, game.rating_count),
    }),
    ageRatings: ageRatings(game.age_ratings),
    timeToBeat: timeToBeat(time),
    screenshots: game.screenshots
      .flatMap(({ image_id }) => imageUrl(image_id, 'screenshot_big') ?? [])
      .slice(0, MAX_SCREENSHOTS),
    videos: game.videos.flatMap(({ name, video_id }) =>
      video_id && /^[\w-]{5,20}$/.test(video_id)
        ? [{ name: name ?? 'Trailer', youtubeId: video_id }]
        : [],
    ),
    stores: stores(game.websites),
    dlcs: references(game.dlcs),
    expansions: references(game.expansions),
    similarGames: references(game.similar_games),
  });
  return { ...summaryOf(game), genres: tags(game.genres), details };
}
