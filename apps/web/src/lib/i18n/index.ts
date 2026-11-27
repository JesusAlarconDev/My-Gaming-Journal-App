import type { Locale } from '@game-journal/contracts';
import { createContext, useContext, useMemo } from 'react';
import { en } from './en';
import { es } from './es';
import type { Translations } from './types';

export type { Translations } from './types';

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TranslationKey = Leaves<Translations>;
export type TranslateParams = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: TranslateParams) => string;

export const dictionaries: Record<Locale, Translations> = { es, en };

export const DEFAULT_LOCALE: Locale = 'es';

/** Each language named in itself, whatever the active one is. */
export const LOCALE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };

/** The tags `Intl` formats and compares with. */
export const LOCALE_TAGS: Record<Locale, string> = { es: 'es-ES', en: 'en-US' };

let activeLocale: Locale = DEFAULT_LOCALE;

/** The language `t` translates to. `LocaleProvider` keeps it in step with what the player chose. */
export function getLocale(): Locale {
  return activeLocale;
}

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}

function lookup(locale: Locale, key: string): string {
  let node: unknown = dictionaries[locale];
  for (const part of key.split('.')) {
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : key;
}

/** Translates `key` in `locale`, replacing `{name}` placeholders. */
export function translate(locale: Locale, key: TranslationKey, params?: TranslateParams): string {
  return lookup(locale, key).replace(/\{(\w+)\}/g, (match, name: string) =>
    params && name in params ? String(params[name]) : match,
  );
}

/** Translates `key` in the active language. For logic outside components; components use `useT`. */
export const t: Translate = (key, params) => translate(activeLocale, key, params);

/**
 * The language chosen in `LocaleProvider`, or null outside it. Lives here so `useT` can read it
 * without depending on the provider's module.
 */
export const LocaleContext = createContext<Locale | null>(null);

/** The language of the closest `LocaleProvider`, or the active one outside it. */
export function useActiveLocale(): Locale {
  return useContext(LocaleContext) ?? activeLocale;
}

/**
 * Translates in the language of the closest `LocaleProvider` (the active one outside it). The
 * function changes when the language does, so whoever uses it paints again.
 */
export function useT(): Translate {
  const locale = useActiveLocale();
  return useMemo<Translate>(() => (key, params) => translate(locale, key, params), [locale]);
}
