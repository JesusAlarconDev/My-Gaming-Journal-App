import { LOCALES } from '@game-journal/contracts';
import {
  dictionaries,
  getLocale,
  LOCALE_NAMES,
  setActiveLocale,
  t,
  translate,
  type TranslationKey,
} from './index';

afterEach(() => setActiveLocale('es'));

/** Every text of a dictionary, by its full key. */
function leaves(node: unknown, prefix = ''): Map<string, unknown> {
  const result = new Map<string, unknown>();
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = `${prefix}${key}`;
    if (typeof value === 'object' && value !== null) {
      for (const [inner, text] of leaves(value, `${path}.`)) result.set(inner, text);
    } else {
      result.set(path, value);
    }
  }
  return result;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('t', () => {
  it('translates a key', () => {
    expect(t('status.playing')).toBe('Jugando');
  });

  it('interpolates params', () => {
    expect(t('rating.label', { value: 3 })).toBe('3 de 5 estrellas');
  });

  it('keeps unknown placeholders untouched', () => {
    expect(t('rating.label')).toBe('{value} de 5 estrellas');
  });

  it('starts in Spanish and follows the active language', () => {
    expect(getLocale()).toBe('es');
    setActiveLocale('en');
    expect(t('status.playing')).toBe(translate('en', 'status.playing'));
    expect(t('status.playing')).toBe(dictionaries.en.status.playing);
  });
});

describe('translate', () => {
  it('translates in the language it is given, whatever the active one', () => {
    setActiveLocale('en');
    expect(translate('es', 'status.playing')).toBe('Jugando');
    expect(translate('en', 'app.name')).toBe('Game Journal');
  });
});

describe('the dictionaries', () => {
  const spanish = leaves(dictionaries.es);

  it.each(LOCALES)('%s has exactly the keys of Spanish, all with text', (locale) => {
    const texts = leaves(dictionaries[locale]);
    expect([...texts.keys()].sort()).toEqual([...spanish.keys()].sort());
    for (const [key, text] of texts) {
      expect(typeof text, key).toBe('string');
      expect((text as string).trim(), key).not.toBe('');
    }
  });

  it.each(LOCALES)('%s keeps the placeholders of each Spanish text', (locale) => {
    const texts = leaves(dictionaries[locale]);
    for (const [key, text] of spanish) {
      expect(placeholders(texts.get(key) as string), key).toEqual(placeholders(text as string));
    }
  });

  it('names each language in itself', () => {
    expect(LOCALE_NAMES).toEqual({ es: 'Español', en: 'English' });
  });

  it('does not translate the name of the app', () => {
    const key: TranslationKey = 'app.name';
    expect(translate('es', key)).toBe(translate('en', key));
  });
});
