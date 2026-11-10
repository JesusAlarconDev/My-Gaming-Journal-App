import { normalizeTitle } from './text';

describe('normalizeTitle', () => {
  it('lower-cases', () => {
    expect(normalizeTitle('HADES')).toBe('hades');
  });

  it('strips accents', () => {
    expect(normalizeTitle('Pokémon Rojo — Édición Ñandú')).toBe('pokemon rojo — edicion nandu');
  });

  it('trims and collapses whitespace', () => {
    expect(normalizeTitle('  Hollow \t  Knight \n')).toBe('hollow knight');
  });

  it('returns an empty string for empty or blank input', () => {
    expect(normalizeTitle('')).toBe('');
    expect(normalizeTitle('   ')).toBe('');
  });

  it('makes titles that differ only in case, accents or spaces equal', () => {
    expect(normalizeTitle('Disco  Elysium')).toBe(normalizeTitle('disco elysium'));
    expect(normalizeTitle('Café')).toBe(normalizeTitle('cafe'));
  });
});
