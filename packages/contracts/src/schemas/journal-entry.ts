import { z } from 'zod';
import { CAPTURE_LIMIT } from '../captures';
import { GAME_STATUSES, RATING_CATEGORIES } from '../journal-entry';
import { TEXT_MAX } from '../text';
import { igdbIdSchema } from './game';

const DAY_MS = 86_400_000;

/**
 * Whether an ISO date falls no later than tomorrow, in UTC. The app stores the player's local day
 * at midnight UTC, so for someone ahead of UTC that day can already be "tomorrow" on the server.
 */
export function notAfterTomorrow(iso: string, now: Date = new Date()): boolean {
  const day = Math.floor(Date.parse(iso) / DAY_MS);
  const today = Math.floor(now.getTime() / DAY_MS);
  return day <= today + 1;
}

export const ratingSchema = z.literal([1, 2, 3, 4, 5]);

/** Each category is optional; a missing one means "not rated". */
export const categoryRatingsSchema = z.partialRecord(z.enum(RATING_CATEGORIES), ratingSchema);

const text = z.string().max(TEXT_MAX, `The text is longer than ${TEXT_MAX} characters`);

/** What the player writes in an entry, without its game. */
const writtenShape = {
  status: z.enum(GAME_STATUSES),
  rating: ratingSchema.optional(),
  review: text.optional(),
  /** Free text: what the player liked. Empty or missing means no text. */
  likedText: text.optional(),
  /** Free text: what the player did not like. Empty or missing means no text. */
  dislikedText: text.optional(),
  categoryRatings: categoryRatingsSchema.optional(),
  /** ISO 8601 date at midnight UTC: only the day matters. */
  startedAt: z.iso.datetime().optional(),
  /** ISO 8601 date at midnight UTC: only the day matters. */
  completedAt: z.iso.datetime().optional(),
  playtimeMinutes: z.int().min(0).optional(),
};

type WrittenDates = { startedAt?: string | undefined; completedAt?: string | undefined };

/** A date that can be read, or undefined: an unreadable one already failed on its own field. */
function readable(date: string | undefined): string | undefined {
  return date !== undefined && !Number.isNaN(Date.parse(date)) ? date : undefined;
}

/** The rules between fields: no future days, and the end not before the start. */
function checkDates(value: WrittenDates, ctx: z.RefinementCtx): void {
  const startedAt = readable(value.startedAt);
  const completedAt = readable(value.completedAt);
  for (const [field, date] of [
    ['startedAt', startedAt],
    ['completedAt', completedAt],
  ] as const) {
    if (date !== undefined && !notAfterTomorrow(date)) {
      ctx.addIssue({ code: 'custom', path: [field], message: 'The day is in the future' });
    }
  }
  if (
    startedAt !== undefined &&
    completedAt !== undefined &&
    Date.parse(completedAt) < Date.parse(startedAt)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['completedAt'],
      message: 'completedAt must not be before startedAt',
    });
  }
}

export const entryCaptureSchema = z.object({
  id: z.string(),
  /** The big version, for the viewer. */
  url: z.string(),
  /** The one in the frame of the book. */
  thumbUrl: z.string(),
});

/**
 * The screenshots the entry ends up with, all of them and in order. Missing: none for a new entry,
 * and no change when editing.
 */
const captureIds = z
  .array(z.string().min(1))
  .max(CAPTURE_LIMIT)
  .refine((ids) => new Set(ids).size === ids.length, 'A capture is repeated')
  .optional();

const inputShape = { ...writtenShape, captureIds };

/** What the player can change in an entry: everything they write except its game. */
export const journalEntryFieldsSchema = z.object(inputShape).superRefine(checkDates);

/** Fields the player writes. The service adds `id`, `userId`, `loggedAt` and `captures`. */
export const journalEntryInputSchema = z
  .object({ gameId: z.string().min(1), ...inputShape })
  .superRefine(checkDates);

/** An entry for a catalogue game that may not be in the collection yet: it is added with it. */
export const catalogEntryInputSchema = z
  .object({ igdbId: igdbIdSchema, ...inputShape })
  .superRefine(checkDates);

/** One entry per (userId, gameId). Dates are ISO 8601 strings. */
export const journalEntrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  gameId: z.string(),
  ...writtenShape,
  loggedAt: z.iso.datetime(),
  /** Titles of games the player might enjoy. Sample data until recommendations exist. */
  suggestedGames: z.array(z.string()).optional(),
  captures: z.array(entryCaptureSchema).max(CAPTURE_LIMIT),
});
