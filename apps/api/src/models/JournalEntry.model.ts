import {
  GAME_STATUSES,
  RATING_CATEGORIES,
  type CategoryRatings,
  type GameStatus,
  type JournalEntry,
  type Rating,
} from '@game-journal/contracts';
import { Schema, model, type Types } from 'mongoose';
import type { CaptureStorage } from '../services/captures/storage';
import { LIVE_ONLY, REMOVED_TTL_SECONDS, withoutUndefined } from './fields';

/** A screenshot of the entry, with what is needed to sign its addresses without another query. */
export interface EntryCaptureDoc {
  captureId: Types.ObjectId;
  publicId: string;
}

export interface JournalEntryDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  gameId: Types.ObjectId;
  status: GameStatus;
  rating?: Rating;
  review?: string;
  likedText?: string;
  dislikedText?: string;
  categoryRatings?: CategoryRatings;
  startedAt?: Date;
  completedAt?: Date;
  playtimeMinutes?: number;
  suggestedGames?: string[];
  /** In order. Entries saved before 013 do not have it. */
  captures?: EntryCaptureDoc[];
  loggedAt: Date;
  /** When it was removed; `null` while it is live. */
  deletedAt: Date | null;
  /** Removed together with its game, so restoring the game brings it back too. */
  deletedWithGame: boolean;
}

const categoryRatingsSchema = new Schema(
  Object.fromEntries(RATING_CATEGORIES.map((category) => [category, { type: Number }])),
  { _id: false },
);

const entryCaptureSchema = new Schema<EntryCaptureDoc>(
  {
    captureId: { type: Schema.Types.ObjectId, ref: 'Capture', required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const journalEntrySchema = new Schema<JournalEntryDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  gameId: { type: Schema.Types.ObjectId, ref: 'Game', required: true },
  status: { type: String, enum: GAME_STATUSES, required: true },
  rating: { type: Number },
  review: { type: String },
  likedText: { type: String },
  dislikedText: { type: String },
  categoryRatings: { type: categoryRatingsSchema, default: undefined },
  startedAt: { type: Date },
  completedAt: { type: Date },
  playtimeMinutes: { type: Number },
  suggestedGames: { type: [String], default: undefined },
  captures: { type: [entryCaptureSchema], default: [] },
  loggedAt: { type: Date, required: true },
  deletedAt: { type: Date, default: null },
  deletedWithGame: { type: Boolean, default: false },
});

journalEntrySchema.index(
  { userId: 1, gameId: 1 },
  { name: 'entries_live_game_unique', unique: true, partialFilterExpression: LIVE_ONLY },
);
journalEntrySchema.index({ userId: 1, loggedAt: -1 }, { name: 'entries_by_logged_at' });
journalEntrySchema.index(
  { deletedAt: 1 },
  { name: 'entries_removed_ttl', expireAfterSeconds: REMOVED_TTL_SECONDS },
);

export const JournalEntryModel = model<JournalEntryDoc>('JournalEntry', journalEntrySchema);

/** Only the categories that have a rating, or nothing when none has. */
function ratedCategories(value: CategoryRatings | undefined): CategoryRatings | undefined {
  if (!value) return undefined;
  const rated = withoutUndefined({ ...value });
  return Object.keys(rated).length > 0 ? rated : undefined;
}

/** The entry as the contract says it; the storage signs the addresses of its screenshots. */
export function toEntry(doc: JournalEntryDoc, storage: Pick<CaptureStorage, 'urls'>): JournalEntry {
  return withoutUndefined({
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    gameId: doc.gameId.toString(),
    status: doc.status,
    rating: doc.rating,
    review: doc.review,
    loggedAt: doc.loggedAt.toISOString(),
    startedAt: doc.startedAt?.toISOString(),
    completedAt: doc.completedAt?.toISOString(),
    playtimeMinutes: doc.playtimeMinutes,
    likedText: doc.likedText,
    dislikedText: doc.dislikedText,
    categoryRatings: ratedCategories(doc.categoryRatings),
    suggestedGames: doc.suggestedGames ? [...doc.suggestedGames] : undefined,
    captures: (doc.captures ?? []).map(({ captureId, publicId }) => ({
      id: captureId.toString(),
      ...storage.urls(publicId),
    })),
  });
}
