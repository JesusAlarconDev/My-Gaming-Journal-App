import type { Game } from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';
import { LIVE_ONLY, REMOVED_TTL_SECONDS, withoutUndefined } from './fields';

export interface GameDoc {
  _id: Types.ObjectId;
  /** Every game belongs to a player. Internal: `Game` in contracts does not carry it. */
  userId: Types.ObjectId;
  title: string;
  /** `normalizeTitle(title)`: what makes two titles the same game. */
  normalizedTitle: string;
  coverUrl?: string;
  platforms: string[];
  genres: string[];
  releaseYear?: number;
  developer?: string;
  description?: string;
  /** When it was removed; `null` while it is live. */
  deletedAt: Date | null;
  createdAt: Date;
}

const gameSchema = new Schema<GameDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    normalizedTitle: { type: String, required: true },
    coverUrl: { type: String },
    platforms: { type: [String], default: [] },
    genres: { type: [String], default: [] },
    releaseYear: { type: Number },
    developer: { type: String },
    description: { type: String },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

gameSchema.index(
  { userId: 1, normalizedTitle: 1 },
  { name: 'games_live_title_unique', unique: true, partialFilterExpression: LIVE_ONLY },
);
gameSchema.index(
  { deletedAt: 1 },
  { name: 'games_removed_ttl', expireAfterSeconds: REMOVED_TTL_SECONDS },
);

export const GameModel = model<GameDoc>('Game', gameSchema);

export function toGame(doc: GameDoc): Game {
  return withoutUndefined({
    id: doc._id.toString(),
    title: doc.title,
    coverUrl: doc.coverUrl,
    platforms: [...doc.platforms],
    genres: [...doc.genres],
    releaseYear: doc.releaseYear,
    developer: doc.developer,
    description: doc.description,
  });
}
