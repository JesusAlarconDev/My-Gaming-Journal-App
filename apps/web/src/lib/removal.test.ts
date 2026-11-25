import { ServiceError } from '@/services/errors';
import { isSampleGame, neighbourId, undoFailureKey } from './removal';

describe('neighbourId', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('is the next one when there is one', () => {
    expect(neighbourId(ids, 'a')).toBe('b');
    expect(neighbourId(ids, 'b')).toBe('c');
  });

  it('is the previous one when the removed one was the last', () => {
    expect(neighbourId(ids, 'd')).toBe('c');
  });

  it('is nothing when it was the only one', () => {
    expect(neighbourId(['a'], 'a')).toBeUndefined();
  });

  it('is nothing when the id is not in the list or the list is empty', () => {
    expect(neighbourId(ids, 'z')).toBeUndefined();
    expect(neighbourId([], 'a')).toBeUndefined();
  });
});

describe('undoFailureKey', () => {
  it.each([
    ['duplicate_entry', 'undo.failed.duplicateEntry'],
    ['duplicate_game', 'undo.failed.duplicateGame'],
    ['not_found', 'undo.failed.notFound'],
    ['invalid', 'undo.failed.generic'],
  ] as const)('maps %s to %s', (code, key) => {
    expect(undoFailureKey(new ServiceError(code, 'x'))).toBe(key);
  });

  it('uses the generic text for an error that is not from a service', () => {
    expect(undoFailureKey(new Error('boom'))).toBe('undo.failed.generic');
    expect(undoFailureKey('boom')).toBe('undo.failed.generic');
    expect(undoFailureKey(undefined)).toBe('undo.failed.generic');
  });
});

describe('isSampleGame', () => {
  it('is true for the games of the catalogue', () => {
    expect(isSampleGame({ id: 'game-hades' })).toBe(true);
  });

  it('is false for a game the player created', () => {
    expect(isSampleGame({ id: 'game-custom-3f2a' })).toBe(false);
  });
});
