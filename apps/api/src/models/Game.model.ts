import {
  emptyGameDetails,
  normalizeTitle,
  type Game,
  type GameDetails,
  type GameTag,
  type GameWithDetails,
} from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';
import type { CatalogGameData } from '../services/catalog/provider';
import { LIVE_ONLY, REMOVED_TTL_SECONDS, withoutUndefined } from './fields';

export interface GameDoc {
  _id: Types.ObjectId;
  /** Every game belongs to a player. Internal: `Game` in contracts does not carry it. */
  userId: Types.ObjectId;
  title: string;
  /** `normalizeTitle(title)`: what makes two of the player's own games the same game. */
  normalizedTitle: string;
  /** Only on games added from the catalogue; it is what makes them unique. */
  igdbId?: number;
  coverUrl?: string;
  platforms: string[];
  /** Documents from before the 012 hold plain text. */
  genres: (GameTag | string)[];
  releaseYear?: number;
  /** The copy of the catalogue's page. */
  details?: GameDetails;
  /** When that copy was read. Internal. */
  catalogFetchedAt?: Date;
  /** Only in documents from before the 012; answered inside `details`. */
  developer?: string;
  description?: string;
  /** When it was removed; `null` while it is live. */
  deletedAt: Date | null;
  createdAt: Date;
}

const tagSchema = new Schema<GameTag>(
  { slug: { type: String }, name: { type: String, required: true } },
  { _id: false },
);

const gameSchema = new Schema<GameDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    normalizedTitle: { type: String, required: true },
    igdbId: { type: Number },
    coverUrl: { type: String },
    platforms: { type: [String], default: [] },
    genres: { type: [tagSchema], default: [] },
    releaseYear: { type: Number },
    // Checked where it comes in (the catalogue's mapping), so it is stored as it is.
    details: { type: Schema.Types.Mixed },
    catalogFetchedAt: { type: Date },
    developer: { type: String },
    description: { type: String },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// A game of the player's own has no `igdbId`, which the index counts as null: two of them cannot
// share a title, while catalogue games (each with its id) can share one with anything.
gameSchema.index(
  { userId: 1, normalizedTitle: 1, igdbId: 1 },
  { name: 'games_live_title_unique', unique: true, partialFilterExpression: LIVE_ONLY },
);
gameSchema.index(
  { userId: 1, igdbId: 1 },
  {
    name: 'games_live_igdb_unique',
    unique: true,
    partialFilterExpression: { ...LIVE_ONLY, igdbId: { $type: 'number' } },
  },
);
gameSchema.index(
  { deletedAt: 1 },
  { name: 'games_removed_ttl', expireAfterSeconds: REMOVED_TTL_SECONDS },
);

export const GameModel = model<GameDoc>('Game', gameSchema);

/** The fields a catalogue page gives to the player's copy of the game. */
export function catalogCopy(data: CatalogGameData, now: Date = new Date()) {
  return withoutUndefined({
    igdbId: data.igdbId,
    title: data.title,
    normalizedTitle: normalizeTitle(data.title),
    coverUrl: data.coverUrl,
    releaseYear: data.releaseYear,
    platforms: data.platforms,
    genres: data.genres,
    details: data.details,
    catalogFetchedAt: now,
  });
}

function toTag(tag: GameTag | string): GameTag {
  return typeof tag === 'string' ? { name: tag } : withoutUndefined({ ...tag });
}

export function toGame(doc: GameDoc): Game {
  return withoutUndefined({
    id: doc._id.toString(),
    title: doc.title,
    source: doc.igdbId ? ('igdb' as const) : ('custom' as const),
    igdbId: doc.igdbId ?? undefined,
    coverUrl: doc.coverUrl,
    platforms: [...doc.platforms],
    genres: doc.genres.map(toTag),
    releaseYear: doc.releaseYear,
  });
}

export function toGameWithDetails(doc: GameDoc): GameWithDetails {
  const before012 = withoutUndefined({
    developers: doc.developer ? [doc.developer] : [],
    summary: doc.description,
  });
  // The empty lists first: MongoDB does not keep empty objects, such as `ratings: {}`.
  return { ...toGame(doc), details: { ...emptyGameDetails(), ...before012, ...doc.details } };
}
