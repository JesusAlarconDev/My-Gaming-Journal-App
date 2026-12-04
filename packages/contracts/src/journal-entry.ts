import type { z } from 'zod';
import type {
  catalogEntryInputSchema,
  categoryRatingsSchema,
  journalEntryInputSchema,
  journalEntrySchema,
  ratingSchema,
} from './schemas/journal-entry';

export const GAME_STATUSES = ['playing', 'completed', 'backlog', 'abandoned', 'on_hold'] as const;

export type GameStatus = (typeof GAME_STATUSES)[number];

export type Rating = z.infer<typeof ratingSchema>;

export const RATING_CATEGORIES = ['gameplay', 'story', 'music', 'graphics'] as const;

export type RatingCategory = (typeof RATING_CATEGORIES)[number];

/** Each category is optional; a missing one means "not rated". */
export type CategoryRatings = z.infer<typeof categoryRatingsSchema>;

/** One entry per (userId, gameId). Dates are ISO 8601 strings. */
export type JournalEntry = z.infer<typeof journalEntrySchema>;

/** Fields the player writes. The service adds `id`, `userId`, `loggedAt` and `captures`. */
export type JournalEntryInput = z.infer<typeof journalEntryInputSchema>;

/** The same, for a catalogue game given by its id instead of the player's game. */
export type CatalogEntryInput = z.infer<typeof catalogEntryInputSchema>;
