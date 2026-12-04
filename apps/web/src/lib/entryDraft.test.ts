import { TEXT_MAX, TITLE_MAX, type JournalEntry } from '@game-journal/contracts';
import {
  draftFromEntry,
  draftToInput,
  emptyDraft,
  hmToMinutes,
  isDirty,
  minutesToHM,
  todayLocal,
  validateDraft,
  type EntryDraft,
} from './entryDraft';

const COMPLETE: JournalEntry = {
  id: 'e1',
  userId: 'u1',
  gameId: 'g1',
  status: 'completed',
  rating: 4,
  review: 'Una reseña.',
  loggedAt: '2026-10-01T10:00:00.000Z',
  startedAt: '2026-09-02T00:00:00.000Z',
  completedAt: '2026-09-30T00:00:00.000Z',
  playtimeMinutes: 4380,
  likedText: 'Me gustó.',
  dislikedText: 'No me gustó.',
  categoryRatings: { gameplay: 5, music: 3 },
  captures: [],
};

const MINIMAL: JournalEntry = {
  id: 'e2',
  userId: 'u1',
  gameId: 'g2',
  status: 'backlog',
  loggedAt: '2026-10-01T10:00:00.000Z',
  captures: [],
};

/** A valid draft to start from in the validation tests. */
function valid(extra: Partial<EntryDraft> = {}): EntryDraft {
  return { ...emptyDraft('g1'), status: 'playing', ...extra };
}

describe('minutes and hours', () => {
  it('splits minutes into hours and minutes', () => {
    expect(minutesToHM(4380)).toEqual({ hours: 73, minutes: 0 });
    expect(minutesToHM(420)).toEqual({ hours: 7, minutes: 0 });
    expect(minutesToHM(150)).toEqual({ hours: 2, minutes: 30 });
    expect(minutesToHM(0)).toEqual({ hours: 0, minutes: 0 });
  });

  it('joins hours and minutes, and returns nothing when both are blank', () => {
    expect(hmToMinutes('', '')).toBeUndefined();
    expect(hmToMinutes('  ', '')).toBeUndefined();
    expect(hmToMinutes('2', '30')).toBe(150);
    expect(hmToMinutes('3', '')).toBe(180);
    expect(hmToMinutes('', '45')).toBe(45);
    expect(hmToMinutes('0', '0')).toBe(0);
    expect(hmToMinutes('abc', '')).toBeUndefined();
  });
});

describe('emptyDraft and draftFromEntry', () => {
  it('starts empty with no status, and with the game when one is given', () => {
    expect(emptyDraft().game).toBeUndefined();
    expect(emptyDraft().status).toBeUndefined();
    expect(emptyDraft('g9').game).toEqual({ kind: 'existing', gameId: 'g9' });
  });

  it('copies a complete entry, with days as YYYY-MM-DD and playtime as hours and minutes', () => {
    expect(draftFromEntry(COMPLETE)).toEqual({
      game: { kind: 'existing', gameId: 'g1' },
      status: 'completed',
      rating: 4,
      review: 'Una reseña.',
      likedText: 'Me gustó.',
      dislikedText: 'No me gustó.',
      categoryRatings: { gameplay: 5, music: 3 },
      captures: [],
      startedAt: '2026-09-02',
      completedAt: '2026-09-30',
      hours: '73',
      minutes: '0',
    });
  });

  it('copies a minimal entry into empty fields', () => {
    expect(draftFromEntry(MINIMAL)).toEqual({
      ...emptyDraft('g2'),
      status: 'backlog',
    });
  });

  it('does not share the category ratings object with the entry', () => {
    const draft = draftFromEntry(COMPLETE);
    draft.categoryRatings.story = 1;
    expect(COMPLETE.categoryRatings).toEqual({ gameplay: 5, music: 3 });
  });
});

describe('isDirty', () => {
  it('is false for an untouched draft', () => {
    expect(isDirty(emptyDraft(), emptyDraft())).toBe(false);
    expect(isDirty(draftFromEntry(COMPLETE), draftFromEntry(COMPLETE))).toBe(false);
  });

  it.each<[string, Partial<EntryDraft>]>([
    ['the game', { game: { kind: 'existing', gameId: 'other' } }],
    ['the status', { status: 'abandoned' }],
    ['the rating', { rating: 1 }],
    ['the review', { review: 'x' }],
    ['what was liked', { likedText: 'x' }],
    ['what was disliked', { dislikedText: 'x' }],
    ['a category', { categoryRatings: { story: 2 } }],
    ['the start day', { startedAt: '2026-01-01' }],
    ['the end day', { completedAt: '2026-01-01' }],
    ['the hours', { hours: '1' }],
    ['the minutes', { minutes: '1' }],
  ])('is true when %s changes', (_name, change) => {
    expect(isDirty(emptyDraft(), { ...emptyDraft(), ...change })).toBe(true);
  });

  it('ignores the order in which categories were rated', () => {
    const a = { ...emptyDraft(), categoryRatings: { gameplay: 5, music: 3 } as const };
    const b = { ...emptyDraft(), categoryRatings: { music: 3, gameplay: 5 } as const };
    expect(isDirty(a, b)).toBe(false);
  });

  it('is false again when a change is undone', () => {
    const initial = draftFromEntry(MINIMAL);
    const edited = { ...initial, review: 'algo' };
    expect(isDirty(initial, edited)).toBe(true);
    expect(isDirty(initial, { ...edited, review: '' })).toBe(false);
  });
});

describe('draftToInput', () => {
  it('keeps only the status when everything else is empty', () => {
    expect(draftToInput(valid(), 'g1')).toEqual({ gameId: 'g1', status: 'playing' });
  });

  it('converts a complete draft: days at midnight UTC and total minutes', () => {
    expect(draftToInput(draftFromEntry(COMPLETE), 'g1')).toEqual({
      gameId: 'g1',
      status: 'completed',
      rating: 4,
      review: 'Una reseña.',
      likedText: 'Me gustó.',
      dislikedText: 'No me gustó.',
      categoryRatings: { gameplay: 5, music: 3 },
      startedAt: '2026-09-02T00:00:00.000Z',
      completedAt: '2026-09-30T00:00:00.000Z',
      playtimeMinutes: 4380,
    });
  });

  it('round-trips an entry through the draft', () => {
    const input = draftToInput(draftFromEntry(COMPLETE), COMPLETE.gameId);
    expect(input).toEqual({
      gameId: COMPLETE.gameId,
      status: COMPLETE.status,
      rating: COMPLETE.rating,
      review: COMPLETE.review,
      likedText: COMPLETE.likedText,
      dislikedText: COMPLETE.dislikedText,
      categoryRatings: COMPLETE.categoryRatings,
      startedAt: COMPLETE.startedAt,
      completedAt: COMPLETE.completedAt,
      playtimeMinutes: COMPLETE.playtimeMinutes,
    });
  });

  it('converts playtime from hours only, minutes only, or an explicit zero', () => {
    expect(draftToInput(valid({ hours: '3' }), 'g1').playtimeMinutes).toBe(180);
    expect(draftToInput(valid({ minutes: '45' }), 'g1').playtimeMinutes).toBe(45);
    expect(draftToInput(valid({ hours: '0', minutes: '0' }), 'g1').playtimeMinutes).toBe(0);
    expect(draftToInput(valid(), 'g1')).not.toHaveProperty('playtimeMinutes');
  });

  it('accepts an end day without a start day', () => {
    const input = draftToInput(valid({ completedAt: '2026-05-05' }), 'g1');
    expect(input.completedAt).toBe('2026-05-05T00:00:00.000Z');
    expect(input).not.toHaveProperty('startedAt');
  });

  it('trims texts and drops the ones left blank', () => {
    const input = draftToInput(
      valid({ review: '  hola  ', likedText: '   ', dislikedText: '\n' }),
      'g1',
    );
    expect(input.review).toBe('hola');
    expect(input).not.toHaveProperty('likedText');
    expect(input).not.toHaveProperty('dislikedText');
  });

  it('keeps only the rated categories', () => {
    const input = draftToInput(valid({ categoryRatings: { story: 2 } }), 'g1');
    expect(input.categoryRatings).toEqual({ story: 2 });
  });

  it('refuses a draft without a status', () => {
    expect(() => draftToInput(emptyDraft('g1'), 'g1')).toThrow();
  });
});

describe('validateDraft', () => {
  const today = '2026-11-09';

  it('accepts a draft with a game and a status', () => {
    expect(validateDraft(valid(), today)).toEqual({});
  });

  it('requires a game and a status', () => {
    const errors = validateDraft(emptyDraft(), today);
    expect(errors.game?.key).toBe('book.errors.gameRequired');
    expect(errors.status?.key).toBe('book.errors.statusRequired');
  });

  describe('a title typed by the player', () => {
    const withTitle = (title: string) => valid({ game: { kind: 'new', title } });

    it('must not be empty or only spaces', () => {
      expect(validateDraft(withTitle(''), today).game?.key).toBe('book.errors.titleRequired');
      expect(validateDraft(withTitle('   '), today).game?.key).toBe('book.errors.titleRequired');
    });

    it('allows up to 120 characters and no more', () => {
      expect(validateDraft(withTitle('a'.repeat(TITLE_MAX)), today).game).toBeUndefined();
      const tooLong = validateDraft(withTitle('a'.repeat(TITLE_MAX + 1)), today).game;
      expect(tooLong).toEqual({ key: 'book.errors.titleTooLong', params: { max: TITLE_MAX } });
    });
  });

  it.each(['review', 'likedText', 'dislikedText'] as const)(
    'allows %s up to 2000 characters and no more',
    (field) => {
      expect(validateDraft(valid({ [field]: 'a'.repeat(TEXT_MAX) }), today)[field]).toBeUndefined();
      expect(validateDraft(valid({ [field]: 'a'.repeat(TEXT_MAX + 1) }), today)[field]).toEqual({
        key: 'book.errors.textTooLong',
        params: { max: TEXT_MAX },
      });
    },
  );

  describe('days', () => {
    it('accepts today but not tomorrow', () => {
      expect(validateDraft(valid({ startedAt: today }), today).startedAt).toBeUndefined();
      expect(validateDraft(valid({ startedAt: '2026-11-10' }), today).startedAt?.key).toBe(
        'book.errors.dateInFuture',
      );
      expect(validateDraft(valid({ completedAt: '2026-11-10' }), today).completedAt?.key).toBe(
        'book.errors.dateInFuture',
      );
    });

    it('accepts an end day equal to the start day, and rejects an earlier one', () => {
      const same = valid({ startedAt: '2026-05-05', completedAt: '2026-05-05' });
      expect(validateDraft(same, today)).toEqual({});
      const earlier = valid({ startedAt: '2026-05-05', completedAt: '2026-05-04' });
      expect(validateDraft(earlier, today).completedAt?.key).toBe(
        'book.errors.completedBeforeStarted',
      );
    });

    it('accepts an end day without a start day', () => {
      expect(validateDraft(valid({ completedAt: '2026-05-05' }), today)).toEqual({});
    });

    it('rejects text that is not a real day', () => {
      expect(validateDraft(valid({ startedAt: '2026-02-30' }), today).startedAt?.key).toBe(
        'book.errors.invalidDate',
      );
      expect(validateDraft(valid({ completedAt: 'ayer' }), today).completedAt?.key).toBe(
        'book.errors.invalidDate',
      );
    });
  });

  describe('playtime', () => {
    it('accepts whole hours from 0 and minutes from 0 to 59', () => {
      expect(validateDraft(valid({ hours: '0', minutes: '0' }), today)).toEqual({});
      expect(validateDraft(valid({ hours: '120', minutes: '59' }), today)).toEqual({});
      expect(validateDraft(valid({ hours: '5' }), today)).toEqual({});
      expect(validateDraft(valid({ minutes: '5' }), today)).toEqual({});
    });

    it.each(['-1', '1.5', '1,5', 'abc', '1e3'])('rejects %s as hours', (hours) => {
      expect(validateDraft(valid({ hours }), today).hours?.key).toBe('book.errors.invalidHours');
    });

    it.each(['60', '-1', '1.5', 'abc', '99'])('rejects %s as minutes', (minutes) => {
      expect(validateDraft(valid({ minutes }), today).minutes?.key).toBe(
        'book.errors.invalidMinutes',
      );
    });
  });

  it('reports several errors at once', () => {
    const errors = validateDraft(valid({ status: undefined, hours: 'x', minutes: '70' }), today);
    expect(Object.keys(errors).sort()).toEqual(['hours', 'minutes', 'status']);
  });
});

describe('todayLocal', () => {
  it('formats the local calendar day', () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(todayLocal(new Date(2026, 10, 9, 0, 5))).toBe('2026-11-09');
  });
});

describe('a catalogue game in the draft (012)', () => {
  it('is a valid game to save', () => {
    const draft = {
      ...emptyDraft(),
      status: 'playing' as const,
      game: { kind: 'catalog' as const, igdbId: 104, title: 'Hollow Knight: Silksong' },
    };
    expect(validateDraft(draft, '2026-12-02')).toEqual({});
  });
});

describe('captures in the draft (013)', () => {
  const capture = (id: string) => ({ id, url: `/${id}`, thumbUrl: `/${id}` });
  const entry = { ...MINIMAL, captures: [capture('a'), capture('b')] };
  const initial = draftFromEntry(entry);
  const withCaptures = (...ids: string[]) => ({ ...initial, captures: ids.map(capture) });

  it('starts with the ones of the entry, in a list of its own', () => {
    expect(emptyDraft().captures).toEqual([]);
    expect(initial.captures).toEqual(entry.captures);
    expect(initial.captures).not.toBe(entry.captures);
  });

  it('is changed by adding, removing or reordering, and by nothing else', () => {
    expect(isDirty(initial, withCaptures('a', 'b', 'c'))).toBe(true);
    expect(isDirty(initial, withCaptures('a'))).toBe(true);
    expect(isDirty(initial, withCaptures('b', 'a'))).toBe(true);
    expect(isDirty(initial, withCaptures('a', 'b'))).toBe(false);
    // The same capture signed again is the same capture.
    const resigned = initial.captures.map((one) => ({ ...one, url: `${one.url}?again` }));
    expect(isDirty(initial, { ...initial, captures: resigned })).toBe(false);
  });

  it('sends their ids in order, and nothing when there are none', () => {
    expect(draftToInput(withCaptures('b', 'a'), 'g2').captureIds).toEqual(['b', 'a']);
    expect(draftToInput(withCaptures(), 'g2')).not.toHaveProperty('captureIds');
  });
});
