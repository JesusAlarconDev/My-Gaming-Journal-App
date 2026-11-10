import type { JournalEntryInput } from '@game-journal/contracts';
import { validateEntryInput } from './entryInput';

const MINIMAL: JournalEntryInput = { gameId: 'g1', status: 'backlog' };

const COMPLETE: JournalEntryInput = {
  gameId: 'g1',
  status: 'completed',
  rating: 5,
  review: 'Genial.',
  likedText: 'Todo.',
  dislikedText: 'Nada.',
  categoryRatings: { gameplay: 5, story: 1 },
  startedAt: '2026-09-02T00:00:00.000Z',
  completedAt: '2026-09-30T00:00:00.000Z',
  playtimeMinutes: 0,
};

/** Builds an input that breaks the type on purpose, as bad data from outside would. */
const bad = (extra: Record<string, unknown>) =>
  ({ ...MINIMAL, ...extra }) as unknown as JournalEntryInput;

describe('validateEntryInput', () => {
  it('accepts a minimal and a complete input', () => {
    expect(validateEntryInput(MINIMAL)).toEqual([]);
    expect(validateEntryInput(COMPLETE)).toEqual([]);
  });

  it('requires a game and a valid status', () => {
    expect(validateEntryInput(bad({ gameId: '' }))).toHaveLength(1);
    expect(validateEntryInput(bad({ status: 'finished' }))).toHaveLength(1);
    expect(validateEntryInput(bad({ status: undefined }))).toHaveLength(1);
  });

  it.each([0, 6, 2.5, '3', null])('rejects %p as a rating', (rating) => {
    expect(validateEntryInput(bad({ rating }))).toHaveLength(1);
  });

  it.each([1, 2, 3, 4, 5])('accepts %p as a rating', (rating) => {
    expect(validateEntryInput(bad({ rating }))).toEqual([]);
  });

  it('rejects category ratings out of range and unknown categories', () => {
    expect(validateEntryInput(bad({ categoryRatings: { gameplay: 0 } }))).toHaveLength(1);
    expect(validateEntryInput(bad({ categoryRatings: { music: 6 } }))).toHaveLength(1);
    expect(validateEntryInput(bad({ categoryRatings: { smell: 3 } }))).toHaveLength(1);
  });

  it('accepts an end day equal to the start day, and rejects an earlier one', () => {
    const day = '2026-05-05T00:00:00.000Z';
    expect(validateEntryInput({ ...MINIMAL, startedAt: day, completedAt: day })).toEqual([]);
    expect(
      validateEntryInput({
        ...MINIMAL,
        startedAt: day,
        completedAt: '2026-05-04T00:00:00.000Z',
      }),
    ).toHaveLength(1);
  });

  it('accepts an end day alone and rejects days that are not dates', () => {
    expect(validateEntryInput({ ...MINIMAL, completedAt: '2026-05-05T00:00:00.000Z' })).toEqual([]);
    expect(validateEntryInput(bad({ startedAt: 'ayer' }))).toHaveLength(1);
    expect(validateEntryInput(bad({ completedAt: 'mañana' }))).toHaveLength(1);
  });

  it.each([-1, 1.5, Number.NaN, '30'])('rejects %p as playtime', (playtimeMinutes) => {
    expect(validateEntryInput(bad({ playtimeMinutes }))).toHaveLength(1);
  });

  it('accepts zero and large whole playtimes', () => {
    expect(validateEntryInput({ ...MINIMAL, playtimeMinutes: 0 })).toEqual([]);
    expect(validateEntryInput({ ...MINIMAL, playtimeMinutes: 600000 })).toEqual([]);
  });

  it('lists every problem', () => {
    expect(validateEntryInput(bad({ rating: 9, playtimeMinutes: -5 }))).toHaveLength(2);
  });
});
