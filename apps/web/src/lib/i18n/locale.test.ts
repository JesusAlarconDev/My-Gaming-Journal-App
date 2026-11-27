import { isLocale } from '@game-journal/contracts';

describe('isLocale', () => {
  it('accepts the available languages', () => {
    expect(isLocale('es')).toBe(true);
    expect(isLocale('en')).toBe(true);
  });

  it('rejects anything else', () => {
    for (const value of ['fr', 'EN', '', undefined, null, 3, {}]) {
      expect(isLocale(value)).toBe(false);
    }
  });
});
