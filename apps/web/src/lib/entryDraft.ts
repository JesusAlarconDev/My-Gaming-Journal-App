import {
  RATING_CATEGORIES,
  TEXT_MAX,
  TITLE_MAX,
  type CategoryRatings,
  type EntryCapture,
  type GameStatus,
  type JournalEntry,
  type JournalEntryInput,
  type Rating,
} from '@game-journal/contracts';
import type { TranslateParams, TranslationKey } from './i18n';

export const MINUTES_MAX = 59;

/** The game of a draft: one that exists, or a title the player typed that becomes a new game on save. */
export type DraftGame =
  | { kind: 'existing'; gameId: string }
  | { kind: 'new'; title: string }
  /** A catalogue game the player does not have: it is added when the entry is saved. */
  | { kind: 'catalog'; igdbId: number; title: string; coverUrl?: string };

/**
 * What the form holds while the player writes. Dates are `YYYY-MM-DD` and numbers are text,
 * exactly as the fields hand them over; `draftToInput` turns them into a `JournalEntryInput`.
 */
export interface EntryDraft {
  game?: DraftGame;
  /** No initial value: the player must choose one. */
  status?: GameStatus;
  rating?: Rating;
  review: string;
  likedText: string;
  dislikedText: string;
  categoryRatings: CategoryRatings;
  startedAt: string;
  completedAt: string;
  hours: string;
  minutes: string;
  /** The captures the entry keeps, in order: its own and the ones uploaded while writing. */
  captures: EntryCapture[];
}

export function emptyDraft(gameId?: string): EntryDraft {
  return {
    game: gameId ? { kind: 'existing', gameId } : undefined,
    review: '',
    likedText: '',
    dislikedText: '',
    categoryRatings: {},
    startedAt: '',
    completedAt: '',
    hours: '',
    minutes: '',
    captures: [],
  };
}

export function minutesToHM(totalMinutes: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.round(totalMinutes));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Total minutes, or `undefined` when both fields are blank (nothing was written). */
export function hmToMinutes(hours: string, minutes: string): number | undefined {
  if (hours.trim() === '' && minutes.trim() === '') return undefined;
  const total = Number(hours.trim() || 0) * 60 + Number(minutes.trim() || 0);
  return Number.isFinite(total) ? total : undefined;
}

export function draftFromEntry(entry: JournalEntry): EntryDraft {
  const played =
    entry.playtimeMinutes === undefined ? undefined : minutesToHM(entry.playtimeMinutes);
  return {
    game: { kind: 'existing', gameId: entry.gameId },
    status: entry.status,
    rating: entry.rating,
    review: entry.review ?? '',
    likedText: entry.likedText ?? '',
    dislikedText: entry.dislikedText ?? '',
    categoryRatings: { ...entry.categoryRatings },
    startedAt: entry.startedAt?.slice(0, 10) ?? '',
    completedAt: entry.completedAt?.slice(0, 10) ?? '',
    hours: played ? String(played.hours) : '',
    minutes: played ? String(played.minutes) : '',
    captures: [...entry.captures],
  };
}

/** A comparable form of the draft: category order and absent values do not matter. */
function snapshot(draft: EntryDraft): string {
  return JSON.stringify({
    ...draft,
    categoryRatings: RATING_CATEGORIES.map((category) => draft.categoryRatings[category] ?? null),
    // Which captures and in what order; their addresses are not something the player writes.
    captures: draft.captures.map((capture) => capture.id),
  });
}

/** True when `draft` differs from `initial` in any field. */
export function isDirty(initial: EntryDraft, draft: EntryDraft): boolean {
  return snapshot(initial) !== snapshot(draft);
}

function textOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function toIsoDay(day: string): string | undefined {
  return day === '' ? undefined : `${day}T00:00:00.000Z`;
}

/** What the player wrote, without the game. The draft must already be valid (`validateDraft`). */
export function draftToFields(draft: EntryDraft): Omit<JournalEntryInput, 'gameId'> {
  if (!draft.status) throw new Error('Cannot build an entry without a status.');

  const categoryRatings: CategoryRatings = {};
  for (const category of RATING_CATEGORIES) {
    const value = draft.categoryRatings[category];
    if (value !== undefined) categoryRatings[category] = value;
  }

  const input: Omit<JournalEntryInput, 'gameId'> = { status: draft.status };
  if (draft.rating !== undefined) input.rating = draft.rating;
  const review = textOrUndefined(draft.review);
  if (review) input.review = review;
  const likedText = textOrUndefined(draft.likedText);
  if (likedText) input.likedText = likedText;
  const dislikedText = textOrUndefined(draft.dislikedText);
  if (dislikedText) input.dislikedText = dislikedText;
  if (Object.keys(categoryRatings).length > 0) input.categoryRatings = categoryRatings;
  const startedAt = toIsoDay(draft.startedAt);
  if (startedAt) input.startedAt = startedAt;
  const completedAt = toIsoDay(draft.completedAt);
  if (completedAt) input.completedAt = completedAt;
  const playtimeMinutes = hmToMinutes(draft.hours, draft.minutes);
  if (playtimeMinutes !== undefined) input.playtimeMinutes = playtimeMinutes;
  if (draft.captures.length > 0) input.captureIds = draft.captures.map((capture) => capture.id);
  return input;
}

/** The entry data to create an entry for `gameId`. The draft must already be valid. */
export function draftToInput(draft: EntryDraft, gameId: string): JournalEntryInput {
  return { gameId, ...draftToFields(draft) };
}

export type DraftField =
  | 'game'
  | 'status'
  | 'review'
  | 'likedText'
  | 'dislikedText'
  | 'startedAt'
  | 'completedAt'
  | 'hours'
  | 'minutes';

export interface DraftError {
  key: TranslationKey;
  params?: TranslateParams;
}

export type DraftErrors = Partial<Record<DraftField, DraftError>>;

/** Local calendar day as `YYYY-MM-DD`: "today" for the player, whatever the UTC date is. */
export function todayLocal(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === date
  );
}

/** Returns the error of each invalid field; an empty object means the draft can be saved. */
export function validateDraft(draft: EntryDraft, today: string): DraftErrors {
  const errors: DraftErrors = {};

  if (!draft.game) {
    errors.game = { key: 'book.errors.gameRequired' };
  } else if (draft.game.kind === 'new') {
    const title = draft.game.title.trim();
    if (title === '') errors.game = { key: 'book.errors.titleRequired' };
    else if (title.length > TITLE_MAX) {
      errors.game = { key: 'book.errors.titleTooLong', params: { max: TITLE_MAX } };
    }
  }

  if (!draft.status) errors.status = { key: 'book.errors.statusRequired' };

  for (const field of ['review', 'likedText', 'dislikedText'] as const) {
    if (draft[field].length > TEXT_MAX) {
      errors[field] = { key: 'book.errors.textTooLong', params: { max: TEXT_MAX } };
    }
  }

  for (const field of ['startedAt', 'completedAt'] as const) {
    const day = draft[field];
    if (day === '') continue;
    if (!isRealDay(day)) errors[field] = { key: 'book.errors.invalidDate' };
    else if (day > today) errors[field] = { key: 'book.errors.dateInFuture' };
  }
  if (
    !errors.startedAt &&
    !errors.completedAt &&
    draft.startedAt !== '' &&
    draft.completedAt !== '' &&
    draft.completedAt < draft.startedAt
  ) {
    errors.completedAt = { key: 'book.errors.completedBeforeStarted' };
  }

  const hours = draft.hours.trim();
  if (hours !== '' && !/^\d+$/.test(hours)) errors.hours = { key: 'book.errors.invalidHours' };
  const minutes = draft.minutes.trim();
  if (minutes !== '' && (!/^\d+$/.test(minutes) || Number(minutes) > MINUTES_MAX)) {
    errors.minutes = { key: 'book.errors.invalidMinutes' };
  }

  return errors;
}
