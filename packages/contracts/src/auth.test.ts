import { describe, expect, it } from 'vitest';
import {
  EMAIL_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  isValidEmail,
  normalizeEmail,
  normalizePassword,
  passwordProblems,
} from './auth';

describe('normalizeEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  Alex@Example.COM \n')).toBe('alex@example.com');
  });
});

describe('isValidEmail', () => {
  it('accepts ordinary emails', () => {
    expect(isValidEmail('alex@example.com')).toBe(true);
    expect(isValidEmail('alex.p+games@mail.example.co.uk')).toBe(true);
  });

  it('rejects what is not an email', () => {
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('alex')).toBe(false);
    expect(isValidEmail('alex@example')).toBe(false);
    expect(isValidEmail('@example.com')).toBe(false);
    expect(isValidEmail('alex @example.com')).toBe(false);
    expect(isValidEmail('alex@@example.com')).toBe(false);
  });

  it(`rejects emails longer than ${EMAIL_MAX} characters`, () => {
    const domain = '@example.com';
    expect(isValidEmail('a'.repeat(EMAIL_MAX - domain.length) + domain)).toBe(true);
    expect(isValidEmail('a'.repeat(EMAIL_MAX - domain.length + 1) + domain)).toBe(false);
  });
});

describe('passwordProblems', () => {
  const valid = 'Cozy-journal';

  it('accepts a password that meets every rule', () => {
    expect(passwordProblems(valid)).toEqual([]);
  });

  it(`needs at least ${PASSWORD_MIN} characters`, () => {
    expect(passwordProblems('Cozy-journa')).toEqual(['min_length']);
  });

  it(`allows at most ${PASSWORD_MAX} characters`, () => {
    expect(passwordProblems(`Aa!${'x'.repeat(PASSWORD_MAX - 3)}`)).toEqual([]);
    expect(passwordProblems(`Aa!${'x'.repeat(PASSWORD_MAX - 2)}`)).toEqual(['max_length']);
  });

  it('counts characters, not UTF-16 units', () => {
    // Each emoji is two UTF-16 units but one character.
    expect(passwordProblems('Aa🎮🎮🎮🎮🎮🎮🎮🎮🎮🎮')).toEqual([]);
    expect(passwordProblems('Aa🎮🎮🎮🎮🎮🎮🎮🎮🎮')).toEqual(['min_length']);
  });

  it('needs an upper-case letter, a lower-case letter and a symbol', () => {
    expect(passwordProblems('cozy-journal')).toEqual(['uppercase']);
    expect(passwordProblems('COZY-JOURNAL')).toEqual(['lowercase']);
    expect(passwordProblems('CozyJournal1')).toEqual(['symbol']);
    expect(passwordProblems('123456789012')).toEqual(['uppercase', 'lowercase', 'symbol']);
  });

  it('takes letters of any language', () => {
    expect(passwordProblems('ÉSTA-ES-MÍA-ñ')).toEqual([]);
    expect(passwordProblems('ñandú-ÁRBOL-x')).toEqual([]);
  });

  it('takes any non-letter, non-digit character as a symbol, but not whitespace', () => {
    expect(passwordProblems('CozyJournal€')).toEqual([]);
    expect(passwordProblems('CozyJournal🎮')).toEqual([]);
    expect(passwordProblems('CozyJournal_')).toEqual([]);
    expect(passwordProblems('Cozy Journal')).toEqual(['symbol']);
  });

  it('checks the normalised password', () => {
    // "é" written as "e" plus a combining accent is one character once normalised.
    const decomposed = 'Aa-é'.normalize('NFD') + 'x'.repeat(8);
    expect([...decomposed].length).toBe(13);
    expect(passwordProblems(decomposed)).toEqual([]);
    expect(passwordProblems('Aa-' + 'é'.normalize('NFD') + 'x'.repeat(7))).toEqual(['min_length']);
  });
});

describe('normalizePassword', () => {
  it('makes a composed and a decomposed accent the same password', () => {
    expect(normalizePassword('Café'.normalize('NFD'))).toBe(normalizePassword('Café'));
  });

  it('keeps everything else as it is', () => {
    expect(normalizePassword('  Spaces Kept  ')).toBe('  Spaces Kept  ');
  });
});
