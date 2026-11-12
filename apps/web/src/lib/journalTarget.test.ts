import { journalTargetState, readJournalTarget, type JournalTarget } from './journalTarget';

describe('journalTargetState', () => {
  it('keeps the key the Collection already used to write a new entry', () => {
    expect(journalTargetState({ kind: 'new', gameId: 'game-journey' })).toEqual({
      newEntryGameId: 'game-journey',
    });
  });

  it('uses its own key to open an entry', () => {
    expect(journalTargetState({ kind: 'open', gameId: 'game-hades' })).toEqual({
      openEntryGameId: 'game-hades',
    });
  });
});

describe('readJournalTarget', () => {
  it.each<JournalTarget>([
    { kind: 'new', gameId: 'game-journey' },
    { kind: 'open', gameId: 'game-hades' },
  ])('reads back what it wrote ($kind)', (target) => {
    expect(readJournalTarget(journalTargetState(target))).toEqual(target);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a number', 3],
    ['a string', 'game-hades'],
    ['an empty object', {}],
    ['a value that is not text', { openEntryGameId: 7 }],
    ['an empty text', { newEntryGameId: '' }],
    ['an unrelated key', { gameId: 'game-hades' }],
  ])('finds no target in %s', (_name, state) => {
    expect(readJournalTarget(state)).toBeUndefined();
  });

  it('prefers writing a new entry if a state ever carried both', () => {
    expect(readJournalTarget({ newEntryGameId: 'a', openEntryGameId: 'b' })).toEqual({
      kind: 'new',
      gameId: 'a',
    });
  });
});
