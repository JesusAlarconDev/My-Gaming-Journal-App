import { readRemovedGame, removedGameState, type RemovedGame } from './removedGame';

const removed: RemovedGame = { gameId: 'game-hades', title: 'Hades', hadEntry: true };

describe('removedGame', () => {
  it('reads back what it wrote', () => {
    expect(readRemovedGame(removedGameState(removed))).toEqual(removed);
    expect(readRemovedGame(removedGameState({ ...removed, hadEntry: false }))).toEqual({
      ...removed,
      hadEntry: false,
    });
  });

  it('can be cloned, as the history requires', () => {
    expect(readRemovedGame(structuredClone(removedGameState(removed)))).toEqual(removed);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'game-hades'],
    ['an empty object', {}],
    ['a value that is not an object', { removedGame: 'x' }],
    ['an empty game id', { removedGame: { gameId: '', title: 'x', hadEntry: false } }],
    ['a title that is not text', { removedGame: { gameId: 'a', title: 3, hadEntry: false } }],
    ['hadEntry that is not a boolean', { removedGame: { gameId: 'a', title: 'x', hadEntry: 1 } }],
    ['an unrelated key', { gameId: 'game-hades' }],
  ])('finds nothing removed in %s', (_name, state) => {
    expect(readRemovedGame(state)).toBeUndefined();
  });
});
