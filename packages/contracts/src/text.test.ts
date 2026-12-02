import { describe, expect, it } from 'vitest';
import { cleanCatalogQuery, cleanTitle, normalizeTitle } from './text';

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

describe('cleanTitle', () => {
  it('trims and turns runs of whitespace into a single space', () => {
    expect(cleanTitle('  Hollow \t  Knight \n')).toBe('Hollow Knight');
  });

  it('keeps case and accents', () => {
    expect(cleanTitle('Pokémon  Rojo')).toBe('Pokémon Rojo');
  });

  it('returns an empty string for blank input', () => {
    expect(cleanTitle('   ')).toBe('');
  });
});

describe('cleanCatalogQuery', () => {
  it('turns quotes, backslashes and semicolons into spaces', () => {
    expect(cleanCatalogQuery('"; where id = 1;')).toBe('where id = 1');
    expect(cleanCatalogQuery('a\\"b')).toBe('a b');
  });

  it('turns control characters into spaces and collapses them', () => {
    expect(cleanCatalogQuery('Hollow\t\nKnight\u0000')).toBe('Hollow Knight');
    expect(cleanCatalogQuery('  Disco   Elysium  ')).toBe('Disco Elysium');
  });

  it('keeps accents, apostrophes, punctuation and emojis', () => {
    expect(cleanCatalogQuery("Tom Clancy's: Pokémon 2 (ñ) 🎮")).toBe(
      "Tom Clancy's: Pokémon 2 (ñ) 🎮",
    );
  });
});
