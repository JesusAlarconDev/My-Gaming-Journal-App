import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import type {
  CategoryRatings,
  GameStatus,
  JournalEntry,
  JournalEntryInput,
  Rating,
  RatingCategory,
} from '../journal-entry';
import type { EntryCapture } from '../captures';
import { TEXT_MAX } from '../text';
import {
  catalogEntryInputSchema,
  journalEntryFieldsSchema,
  journalEntryInputSchema,
  journalEntrySchema,
  notAfterTomorrow,
} from './journal-entry';

const NOW = new Date('2026-11-27T15:00:00.000Z');
const TODAY = '2026-11-27T00:00:00.000Z';
const TOMORROW = '2026-11-28T00:00:00.000Z';
const DAY_AFTER_TOMORROW = '2026-11-29T00:00:00.000Z';

const VALID: JournalEntryInput = { gameId: 'g1', status: 'playing' };

/** The fields that failed, as dotted paths. */
function failedFields(value: unknown): string[] {
  const result = journalEntryInputSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('notAfterTomorrow', () => {
  it('accepts today and tomorrow, up to its last instant', () => {
    expect(notAfterTomorrow(TODAY, NOW)).toBe(true);
    expect(notAfterTomorrow(TOMORROW, NOW)).toBe(true);
    expect(notAfterTomorrow('2026-11-28T23:59:59.999Z', NOW)).toBe(true);
  });

  it('rejects the day after tomorrow', () => {
    expect(notAfterTomorrow(DAY_AFTER_TOMORROW, NOW)).toBe(false);
  });

  it('accepts days in the past', () => {
    expect(notAfterTomorrow('2020-01-01T00:00:00.000Z', NOW)).toBe(true);
  });
});

describe('journalEntryInputSchema', () => {
  it('accepts a complete entry', () => {
    const complete: JournalEntryInput = {
      gameId: 'g1',
      status: 'completed',
      rating: 5,
      review: 'Muy bonito',
      likedText: 'La música',
      dislikedText: 'Nada',
      categoryRatings: { gameplay: 4, music: 5 },
      startedAt: '2026-01-01T00:00:00.000Z',
      completedAt: TODAY,
      playtimeMinutes: 90,
    };
    expect(journalEntryInputSchema.parse(complete)).toEqual(complete);
  });

  it('needs a game and a known status', () => {
    expect(failedFields({ status: 'playing' })).toEqual(['gameId']);
    expect(failedFields({ gameId: '', status: 'playing' })).toEqual(['gameId']);
    expect(failedFields({ gameId: 'g1', status: 'finished' })).toEqual(['status']);
  });

  it('accepts ratings from 1 to 5 only', () => {
    for (const rating of [0, 6, 4.5, '5']) {
      expect(failedFields({ ...VALID, rating })).toEqual(['rating']);
    }
  });

  it('rejects unknown categories and bad category ratings', () => {
    expect(failedFields({ ...VALID, categoryRatings: { combat: 3 } })).not.toEqual([]);
    expect(failedFields({ ...VALID, categoryRatings: { music: 7 } })).toEqual([
      'categoryRatings.music',
    ]);
  });

  it('accepts a whole number of minutes, 0 or more', () => {
    expect(failedFields({ ...VALID, playtimeMinutes: 0 })).toEqual([]);
    expect(failedFields({ ...VALID, playtimeMinutes: -1 })).toEqual(['playtimeMinutes']);
    expect(failedFields({ ...VALID, playtimeMinutes: 1.5 })).toEqual(['playtimeMinutes']);
  });

  it(`accepts texts of ${TEXT_MAX} characters and rejects one more`, () => {
    for (const field of ['review', 'likedText', 'dislikedText']) {
      expect(failedFields({ ...VALID, [field]: 'a'.repeat(TEXT_MAX) })).toEqual([]);
      expect(failedFields({ ...VALID, [field]: 'a'.repeat(TEXT_MAX + 1) })).toEqual([field]);
    }
  });

  it('needs ISO dates', () => {
    expect(failedFields({ ...VALID, startedAt: '2026-11-01' })).toEqual(['startedAt']);
    expect(failedFields({ ...VALID, completedAt: 'yesterday' })).toEqual(['completedAt']);
  });

  it('rejects an end before the start', () => {
    expect(
      failedFields({ ...VALID, startedAt: TODAY, completedAt: '2026-11-01T00:00:00.000Z' }),
    ).toEqual(['completedAt']);
    expect(failedFields({ ...VALID, startedAt: TODAY, completedAt: TODAY })).toEqual([]);
  });

  it('accepts days up to tomorrow and rejects later ones', () => {
    expect(failedFields({ ...VALID, startedAt: TOMORROW, completedAt: TOMORROW })).toEqual([]);
    expect(failedFields({ ...VALID, startedAt: DAY_AFTER_TOMORROW })).toEqual(['startedAt']);
    expect(failedFields({ ...VALID, completedAt: DAY_AFTER_TOMORROW })).toEqual(['completedAt']);
  });

  it('drops unknown fields', () => {
    expect(journalEntryInputSchema.parse({ ...VALID, images: ['x'], userId: 'u2' })).toEqual(VALID);
  });
});

describe('journalEntryFieldsSchema', () => {
  it('has the same rules and no game', () => {
    expect(journalEntryFieldsSchema.parse({ gameId: 'g1', status: 'backlog' })).toEqual({
      status: 'backlog',
    });
    expect(journalEntryFieldsSchema.safeParse({ status: 'backlog', rating: 9 }).success).toBe(
      false,
    );
    expect(
      journalEntryFieldsSchema.safeParse({ status: 'backlog', startedAt: DAY_AFTER_TOMORROW })
        .success,
    ).toBe(false);
  });
});

describe('journalEntrySchema', () => {
  it('accepts a stored entry', () => {
    const entry: JournalEntry = {
      id: 'e1',
      userId: 'u1',
      gameId: 'g1',
      status: 'playing',
      loggedAt: '2026-10-28T21:00:00.000Z',
      suggestedGames: ['A'],
      captures: [{ id: 'c1', url: 'https://x/1', thumbUrl: 'https://x/1t' }],
    };
    expect(journalEntrySchema.parse(entry)).toEqual(entry);
  });

  it('holds at most three captures (013 CA 3)', () => {
    const capture = { id: 'c', url: 'u', thumbUrl: 't' };
    const entry = {
      id: 'e1',
      userId: 'u1',
      gameId: 'g1',
      status: 'playing',
      loggedAt: '2026-10-28T21:00:00.000Z',
    };
    const withCaptures = (count: number) =>
      journalEntrySchema.safeParse({ ...entry, captures: Array(count).fill(capture) }).success;
    expect(withCaptures(3)).toBe(true);
    expect(withCaptures(4)).toBe(false);
  });
});

describe('captureIds (013)', () => {
  const inputs = [
    ['journalEntryInputSchema', journalEntryInputSchema, VALID],
    ['journalEntryFieldsSchema', journalEntryFieldsSchema, { status: 'playing' }],
    ['catalogEntryInputSchema', catalogEntryInputSchema, { igdbId: 1, status: 'playing' }],
  ] as const;

  it.each(inputs)('%s takes up to three different ones, or none', (_name, schema, base) => {
    const accepts = (captureIds?: string[]) => schema.safeParse({ ...base, captureIds }).success;
    expect(accepts(undefined)).toBe(true);
    expect(accepts([])).toBe(true);
    expect(accepts(['a', 'b', 'c'])).toBe(true);
    expect(accepts(['a', 'b', 'c', 'd'])).toBe(false);
    expect(accepts(['a', 'a'])).toBe(false);
    expect(accepts([''])).toBe(false);
    expect(schema.parse(base)).not.toHaveProperty('captureIds');
  });
});

describe('inferred types keep their shape', () => {
  it('Rating and CategoryRatings', () => {
    expectTypeOf<Rating>().toEqualTypeOf<1 | 2 | 3 | 4 | 5>();
    expectTypeOf<CategoryRatings>().toEqualTypeOf<Partial<Record<RatingCategory, Rating>>>();
  });

  it('JournalEntryInput', () => {
    expectTypeOf<JournalEntryInput>().toEqualTypeOf<{
      gameId: string;
      status: GameStatus;
      rating?: Rating;
      review?: string;
      likedText?: string;
      dislikedText?: string;
      categoryRatings?: CategoryRatings;
      startedAt?: string;
      completedAt?: string;
      playtimeMinutes?: number;
      captureIds?: string[] | undefined;
    }>();
  });

  it('JournalEntry', () => {
    expectTypeOf<JournalEntry>().toEqualTypeOf<{
      id: string;
      userId: string;
      gameId: string;
      status: GameStatus;
      rating?: Rating;
      review?: string;
      loggedAt: string;
      startedAt?: string;
      completedAt?: string;
      playtimeMinutes?: number;
      likedText?: string;
      dislikedText?: string;
      categoryRatings?: CategoryRatings;
      suggestedGames?: string[];
      captures: EntryCapture[];
    }>();
    expectTypeOf<EntryCapture>().toEqualTypeOf<{ id: string; url: string; thumbUrl: string }>();
  });
});
