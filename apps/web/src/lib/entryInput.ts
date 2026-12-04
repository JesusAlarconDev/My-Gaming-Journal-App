import {
  CAPTURE_LIMIT,
  GAME_STATUSES,
  RATING_CATEGORIES,
  type JournalEntryInput,
} from '@game-journal/contracts';

function isRating(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/**
 * Checks the invariants of the data model (`data-model.md`) on what is about to be stored.
 * Returns what is wrong, in plain English for error messages; an empty list means it is valid.
 * Rules that are only about the form (no future days, text length) live in `validateDraft`.
 */
export function validateEntryInput(input: JournalEntryInput): string[] {
  const problems: string[] = [];

  if (typeof input.gameId !== 'string' || input.gameId === '') problems.push('gameId is required');
  if (!GAME_STATUSES.includes(input.status)) problems.push('status is not a valid status');
  if (input.rating !== undefined && !isRating(input.rating)) {
    problems.push('rating must be an integer from 1 to 5');
  }

  for (const [category, value] of Object.entries(input.categoryRatings ?? {})) {
    if (!(RATING_CATEGORIES as readonly string[]).includes(category)) {
      problems.push(`${category} is not a rating category`);
    } else if (!isRating(value)) {
      problems.push(`${category} must be an integer from 1 to 5`);
    }
  }

  if (input.startedAt !== undefined && !isDate(input.startedAt)) {
    problems.push('startedAt must be a date');
  }
  if (input.completedAt !== undefined && !isDate(input.completedAt)) {
    problems.push('completedAt must be a date');
  }
  if (
    isDate(input.startedAt) &&
    isDate(input.completedAt) &&
    Date.parse(input.completedAt) < Date.parse(input.startedAt)
  ) {
    problems.push('completedAt must not be before startedAt');
  }

  if (
    input.playtimeMinutes !== undefined &&
    !(Number.isInteger(input.playtimeMinutes) && input.playtimeMinutes >= 0)
  ) {
    problems.push('playtimeMinutes must be a whole number, 0 or more');
  }

  const { captureIds = [] } = input;
  if (captureIds.length > CAPTURE_LIMIT) problems.push(`at most ${CAPTURE_LIMIT} captures`);
  if (new Set(captureIds).size !== captureIds.length) problems.push('captures must not repeat');

  return problems;
}
